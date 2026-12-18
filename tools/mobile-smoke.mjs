#!/usr/bin/env node
// Read-only smoke test of the module shell on an emulated phone (headless Chromium).
// It logs in, opens the shell, visits every tab, saves screenshots, checks the text
// contrast and reports console errors that mention pf2e-cm. It clicks only tabs and
// character rows, never an action button, and changes nothing in the world.
//
//   FOUNDRY_URL=https://example.org FOUNDRY_PASSWORD=... node tools/mobile-smoke.mjs
//
// Optional: FOUNDRY_USERS="Player2,Gamemaster" (names as on the join page),
//           SMOKE_OUT=smoke-out (screenshot folder),
//           SMOKE_OVERRIDE_DIR=/path/to/checkout: requests for the module's files
//           (/modules/pf2e-cm/...) are answered from this checkout instead of the server,
//           so an unmerged branch can be tried against a server that runs a release.
//           Build names (main-0.3.0.js) map to the plain names of the repo. Files that
//           exist only on the server (e.g. packs) still come from the server.
// Needs Playwright with Chromium (`npm i -g playwright`, NODE_PATH pointing to it).
// The password comes from the environment only and is never written to a file.

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { createRequire } from "node:module";

const url = (process.env.FOUNDRY_URL ?? "").replace(/\/+$/, "");
const password = process.env.FOUNDRY_PASSWORD;
const users = (process.env.FOUNDRY_USERS ?? "Player2,Gamemaster").split(",").map((u) => u.trim()).filter(Boolean);
const out = process.env.SMOKE_OUT ?? "smoke-out";
const overrideDir = process.env.SMOKE_OVERRIDE_DIR;
const MIME = { ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".html": "text/html" };
if (!url || !password) {
  console.error("FOUNDRY_URL and FOUNDRY_PASSWORD must be set.");
  process.exit(2);
}

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright not found. Install it and set NODE_PATH to its node_modules folder.");
  process.exit(2);
}

mkdirSync(out, { recursive: true });
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1";
const failures = [];

// Runs in the page: list text elements of the shell whose contrast to the effective
// background is below 3:1 (WCAG large-text threshold, deliberately lenient).
function lowContrast() {
  const parse = (c) => c.match(/[\d.]+/g).map(Number);
  const backdrop = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const [r, g, b, a = 1] = parse(getComputedStyle(e).backgroundColor);
      if (a > 0.5) return [r, g, b];
    }
    return [255, 255, 255];
  };
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const bad = [];
  for (const el of document.querySelectorAll("#pf2e-cm-shell *")) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || el.closest("button:disabled")) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none" || +style.opacity === 0) continue;
    const [r, g, b] = parse(style.color);
    const l1 = lum([r, g, b]), l2 = lum(backdrop(el));
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    if (ratio < 3) bad.push(`${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}:1`);
  }
  return bad;
}

const browser = await chromium.launch();
for (const user of users) {
  const tag = user.replace(/\W+/g, "_");
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA,
  });
  const overridden = new Set();
  if (overrideDir) {
    await context.route("**/modules/pf2e-cm/**", (route) => {
      const rel = decodeURIComponent(new URL(route.request().url()).pathname.split("/modules/pf2e-cm/")[1] ?? "");
      const file = normalize(join(overrideDir, rel.replace(/-\d+\.\d+\.\d+(?=\.(js|css)$)/, "")));
      if (rel && rel !== "module.json" && file.startsWith(normalize(overrideDir)) && extname(file) in MIME && existsSync(file)) {
        overridden.add(rel);
        return route.fulfill({ status: 200, contentType: MIME[extname(file)], body: readFileSync(file) });
      }
      return route.continue();
    });
  }
  const page = await context.newPage();
  const problems = [];
  page.on("console", (m) => { if (m.type() === "error" && /pf2e-?cm/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`); });
  page.on("pageerror", (e) => { if (/pf2e-?cm/i.test(String(e.stack ?? e))) problems.push(`pageerror: ${String(e).slice(0, 200)}`); });

  // Foundry's "window too small" notice sits over the form on phones, so submit with Enter
  // and remove notices before every screenshot.
  const clean = () => page.evaluate(() => {
    document.querySelectorAll("#notifications li").forEach((e) => e.remove());
    document.querySelector("#bbmm-new-modules")?.remove();
  });
  const shot = async (name) => { await clean(); await page.screenshot({ path: `${out}/${tag}_${name}.png` }); };
  const text = () => page.evaluate(() => document.querySelector(".pf2e-cm-body")?.innerText ?? "");

  try {
    await page.goto(`${url}/join`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("select[name=userId]");
    await page.selectOption("select[name=userId]", { label: user });
    await page.fill("input[name=password]", password);
    await page.press("input[name=password]", "Enter");
    await page.waitForURL("**/game", { timeout: 60000 });
    await page.waitForFunction(() => window.game?.ready, null, { timeout: 120000 });
    await page.waitForTimeout(6000);

    const info = await page.evaluate(() => ({
      isGM: game.user.isGM, version: game.modules.get("pf2e-cm")?.version, active: game.modules.get("pf2e-cm")?.active,
    }));
    console.log(`\n== ${user} (GM: ${info.isGM}) pf2e-cm ${info.version}, active: ${info.active}`);
    if (overrideDir) console.log(`override: ${overridden.size} file(s) from ${overrideDir}`);
    if (!info.active) throw new Error("pf2e-cm is not active");

    if (!(await page.evaluate(() => !!document.querySelector("#pf2e-cm-shell")))) {
      await page.evaluate(() => document.querySelector("button.pf2e-cm-open")?.click()); // GM opens it by button
      await page.waitForSelector("#pf2e-cm-shell", { timeout: 15000 });
    }
    await page.waitForTimeout(2500);
    await shot("0_start");

    const tabs = await page.$$eval(".pf2e-cm-tabs button", (b) => b.map((x) => x.textContent.trim()));
    console.log("tabs:", tabs.join(", "));
    if (!tabs.length) problems.push("no tabs in shell");

    for (const [i, label] of tabs.entries()) {
      await page.evaluate((l) => [...document.querySelectorAll(".pf2e-cm-tabs button")].find((x) => x.textContent.trim() === l)?.click(), label);
      await page.waitForTimeout(2000);
      await shot(`${i + 1}_${label.replace(/\W+/g, "_")}`);
      const body = await text();
      console.log(`-- ${label}: ${body.split("\n").filter(Boolean).slice(0, 6).join(" | ").slice(0, 200)}`);
      for (const b of await page.evaluate(lowContrast)) problems.push(`contrast in "${label}": ${b}`);
      if (!body.trim()) problems.push(`empty tab "${label}"`);
    }
  } catch (e) {
    problems.push(String(e.message ?? e).split("\n")[0]);
  }

  console.log(problems.length ? `PROBLEMS (${user}):\n  ${problems.join("\n  ")}` : `ok (${user})`);
  failures.push(...problems.map((p) => `${user}: ${p}`));
  await context.close();
}
await browser.close();
console.log(`\nScreenshots in ${out}/`);
process.exit(failures.length ? 1 : 0);
