#!/usr/bin/env python3
"""Build a Foundry module release archive and version-specific manifest."""
import json
import os
import pathlib
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
TAG = sys.argv[1] if len(sys.argv) > 1 else "v0.1.0"
if not TAG.startswith("v") or not TAG[1:] or any(c not in "0123456789." for c in TAG[1:]):
    raise SystemExit("Expected a tag like v0.1.0")
version = TAG[1:]
manifest = json.loads((ROOT / "module.json").read_text(encoding="utf-8"))
manifest["version"] = version
manifest["manifest"] = "https://github.com/oth3llo/PF2e-CM/releases/latest/download/module.json"
manifest["download"] = f"https://github.com/oth3llo/PF2e-CM/releases/download/{TAG}/module.zip"
DIST.mkdir(exist_ok=True)
(DIST / "module.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
with zipfile.ZipFile(DIST / "module.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write(DIST / "module.json", "module.json")
    for subdir in ("scripts",):
        for path in (ROOT / subdir).rglob("*"):
            if path.is_file():
                z.write(path, str(path.relative_to(ROOT)))
with zipfile.ZipFile(DIST / "module.zip") as z:
    assert z.namelist()[0] == "module.json"
    assert z.read("module.json") == (DIST / "module.json").read_bytes()
print(f"Built {TAG}: dist/module.json and dist/module.zip")
