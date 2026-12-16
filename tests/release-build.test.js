import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

const tool = new URL("../tools/", import.meta.url).pathname;

function versioned(source) {
  return execFileSync(
    "python3",
    ["-I", "-B", "-c", "import sys; sys.path.insert(0, sys.argv[1]); from build_release import version_imports; print(version_imports(sys.stdin.read(), '9.9.9'), end='')", tool],
    { input: source, encoding: "utf8" },
  );
}

test("Foundry test 15.12. cache: release adds the version to relative imports", () => {
  const src = [
    'import { a } from "./core/a.js";',
    "import * as b from '../b.js';",
    'import "./side.js";',
    'const { C } = await import("./setup-app.js");',
    'import x from "external.js";',
    'const s = "./not-an-import.js";',
  ].join("\n");
  const out = versioned(src).split("\n");
  assert.equal(out[0], 'import { a } from "./core/a.js?v=9.9.9";');
  assert.equal(out[1], "import * as b from '../b.js?v=9.9.9';");
  assert.equal(out[2], 'import "./side.js?v=9.9.9";');
  assert.equal(out[3], 'const { C } = await import("./setup-app.js?v=9.9.9");');
  assert.equal(out[4], 'import x from "external.js";');
  assert.equal(out[5], 'const s = "./not-an-import.js";');
});

test("Foundry test 15.12. cache: every relative import in scripts/ gets versioned", () => {
  const dir = new URL("../scripts/", import.meta.url);
  const files = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".js"));
  for (const f of files) {
    const out = versioned(readFileSync(new URL(f, dir), "utf8"));
    const plain = out.match(/(?:from|import)\s*\(?\s*["']\.{1,2}\/[^"'?]+\.js["']/g);
    assert.equal(plain, null, `${f}: ${plain}`);
  }
});

test("Foundry test 16.12. cache: entry module and stylesheet get the version in their file name", () => {
  const out = execFileSync(
    "python3",
    ["-I", "-B", "-c", "import sys; sys.path.insert(0, sys.argv[1]); from build_release import versioned_name as v; print(v('scripts/main.js', '9.9.9')); print(v('styles/pf2e-cm.css', '9.9.9'))", tool],
    { encoding: "utf8" },
  ).trim().split("\n");
  assert.deepEqual(out, ["scripts/main-9.9.9.js", "styles/pf2e-cm-9.9.9.css"]);
});
