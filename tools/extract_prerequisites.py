#!/usr/bin/env python3
"""Extract the English feat prerequisites from a PF2e source checkout.

Usage: extract_prerequisites.py <pf2e-repo-path> [output.json]

Reads packs/pf2e/feats/**/*.json (type "feat", system.prerequisites.value[].value) and the
system version from system.pf2e.json. Writes src-v0761/prerequisites-en.json (default) as
{"pf2eVersion": "...", "packs": {"pf2e.feats-srd": {"<_id>": ["text", ...]}}}, sorted and
compact. Only feats with at least one prerequisite are listed.

Run again after every PF2e update:
  python3 tools/extract_prerequisites.py /path/to/pf2e
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACK_NAME = "pf2e.feats-srd"


def fail(message: str) -> None:
    raise SystemExit(f"extract_prerequisites: {message}")


def extract(repo: pathlib.Path) -> dict:
    system_file = repo / "system.pf2e.json"
    if not system_file.is_file():
        fail(f"{system_file} not found")
    version = json.loads(system_file.read_text(encoding="utf-8")).get("version")
    if not version:
        fail("system.pf2e.json has no version")
    feats_dir = repo / "packs" / "pf2e" / "feats"
    if not feats_dir.is_dir():
        fail(f"{feats_dir} not found")
    entries: dict[str, list[str]] = {}
    for path in sorted(feats_dir.rglob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, dict) or data.get("type") != "feat" or not data.get("_id"):
            continue
        values = (((data.get("system") or {}).get("prerequisites") or {}).get("value")) or []
        texts = [v["value"] for v in values if isinstance(v, dict) and isinstance(v.get("value"), str) and v["value"].strip()]
        if texts:
            entries[data["_id"]] = texts
    return {"pf2eVersion": version, "packs": {PACK_NAME: dict(sorted(entries.items()))}}


def main(argv: list[str]) -> None:
    if len(argv) not in (2, 3):
        fail("usage: extract_prerequisites.py <pf2e-repo-path> [output.json]")
    table = extract(pathlib.Path(argv[1]))
    out = pathlib.Path(argv[2]) if len(argv) == 3 else ROOT / "src-v0761" / "prerequisites-en.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(table, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n", encoding="utf-8")
    print(f"{out}: {len(table['packs'][PACK_NAME])} feats (PF2e {table['pf2eVersion']})")


if __name__ == "__main__":
    main(sys.argv)
