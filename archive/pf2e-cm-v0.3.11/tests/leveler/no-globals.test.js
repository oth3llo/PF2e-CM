import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// CLAUDE.md: scripts/core must not touch Foundry globals. The Leveler tests install a
// global game stub, so a regression would not fail them; this scan catches it.
const root = new URL("../../scripts/core", import.meta.url).pathname;
const files = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".js") ? [p] : [];
  });
const GLOBAL = /(?:(?<![.\w$'"`])|\.\.\.)(game|foundry|ui|Hooks|CONST|CONFIG|canvas|fromUuid|fromUuidSync|ChatMessage|renderTemplate|globalThis|localStorage)\s*(\?\.|\.|\()/;

test("L1 no direct Foundry globals in scripts/core", () => {
  const hits = [];
  for (const file of files(root)) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, "");
        if (/^\s*\*/.test(code)) return;
        if (GLOBAL.test(code)) hits.push(`${file.slice(root.length)}:${i + 1}: ${line.trim()}`);
      });
  }
  assert.deepEqual(hits, []);
});

test("L1 context defaults without a Foundry root", async () => {
  const ctx = await import("../../scripts/core/leveler/context.js");
  ctx.setModuleSettings();
  assert.equal(ctx.moduleSetting("enableDualClassSupport"), false);
  assert.equal(ctx.moduleSetting("ancestralParagon"), false);
  const previous = ctx.runtimeRoot();
  ctx.setRuntimeRoot(null);
  assert.deepEqual(ctx.runtimeRoot(), {});
  ctx.setRuntimeRoot(previous);
  ctx.setModuleSettings({ enableDualClassSupport: true });
});
