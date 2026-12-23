#!/usr/bin/env python3
"""Build a Foundry module release archive and version-specific manifest.

Usage: build_release.py vX.Y.Z

The tag must match "version" in module.json. The script refuses to build when
the manifest references a file (esmodules, styles, languages) that would not be
inside the archive.
"""
import json
import pathlib
import re
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
REPO = "https://github.com/oth3llo/PF2e-CM"

# Single source of truth for what ships in module.zip.
# tools/Publish-PF2eCM.ps1 keeps a copy in $managedFolders; change both together.
PACKAGE_DIRS = ("src", "styles", "lang", "assets", "packs")
PACKAGE_FILES = ("README.md", "CHANGELOG.md", "LICENSE-LEVELER.txt")


def fail(message: str) -> None:
    raise SystemExit(f"build_release: {message}")


def referenced_files(manifest: dict) -> list[str]:
    paths = list(manifest.get("esmodules", [])) + list(manifest.get("scripts", []))
    paths += list(manifest.get("styles", []))
    paths += [lang["path"] for lang in manifest.get("languages", [])]
    return paths


# Relative imports in static and dynamic form: from "./x.mjs", import "./x.mjs", import("./x.mjs").
IMPORT_SPECIFIER = re.compile(r"""((?:\bfrom|\bimport)\s*\(?\s*)(["'])(\.{1,2}/[^"'?]+\.m?js)\2""")


def version_imports(source: str, version: str) -> str:
    """Append ?v=<version> to relative module imports so browsers fetch new files after an update.

    Phones keep module files cached across Foundry updates (Foundry test 15.12.2026).
    Every relative import gets the same suffix, so each file still loads as one module instance.
    The entry file named in module.json keeps its plain URL.
    """
    return IMPORT_SPECIFIER.sub(lambda m: f"{m.group(1)}{m.group(2)}{m.group(3)}?v={version}{m.group(2)}", source)


def versioned_name(path: str, version: str) -> str:
    """scripts/main.js -> scripts/main-0.2.1.js.

    The entry module and the stylesheet are loaded by Foundry under the path in module.json,
    without a query string. Browsers kept serving the old main.js after the 0.2.0 update
    (Foundry test 16.12.2026: "ready (0.2.0)" but every import still ?v=0.1.13), so these
    files get the version in their name instead.
    """
    stem, dot, ext = path.rpartition(".")
    return f"{stem}-{version}.{ext}" if dot else f"{path}-{version}"


def main(argv: list[str]) -> None:
    if len(argv) == 2 and argv[1] == "--print-package-dirs":
        print("\n".join(PACKAGE_DIRS))
        return
    if len(argv) != 2:
        fail("expected exactly one argument, a tag like v0.1.0")
    tag = argv[1]
    if not re.fullmatch(r"v\d+\.\d+\.\d+(\.\d+)?", tag):
        fail(f"tag {tag!r} is not of the form vX.Y.Z or vX.Y.Z.W")
    version = tag[1:]

    manifest = json.loads((ROOT / "module.json").read_text(encoding="utf-8"))
    if manifest.get("version") != version:
        fail(f"tag {tag} does not match module.json version {manifest.get('version')!r}")
    manifest["manifest"] = f"{REPO}/releases/latest/download/module.json"
    manifest["download"] = f"{REPO}/releases/download/{tag}/module.zip"

    members: dict[str, pathlib.Path] = {}
    for subdir in PACKAGE_DIRS:
        base = ROOT / subdir
        if base.is_dir():
            for path in sorted(base.rglob("*")):
                if path.is_file():
                    members[path.relative_to(ROOT).as_posix()] = path
    for name in PACKAGE_FILES:
        if (ROOT / name).is_file():
            members[name] = ROOT / name

    missing = [p for p in referenced_files(manifest) if p not in members]
    if missing:
        fail("module.json references files missing from the package: " + ", ".join(missing))

    # Entry modules and stylesheets get the version in their file name (see versioned_name).
    # Folders in the repository carry no version (parallel pull requests would collide on renames);
    # the version enters here, in the file names of everything Foundry or the browser may cache by URL.
    languages = manifest.get("languages", [])
    renamed = {p: versioned_name(p, version) for p in list(manifest.get("esmodules", [])) + list(manifest.get("styles", [])) + [lang["path"] for lang in languages]}
    manifest["esmodules"] = [renamed[p] for p in manifest.get("esmodules", [])]
    manifest["styles"] = [renamed[p] for p in manifest.get("styles", [])]
    manifest["languages"] = [{**lang, "path": renamed[lang["path"]]} for lang in languages]
    members = {renamed.get(name, name): path for name, path in members.items()}

    DIST.mkdir(exist_ok=True)
    manifest_bytes = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    (DIST / "module.json").write_bytes(manifest_bytes)
    with zipfile.ZipFile(DIST / "module.zip", "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("module.json", manifest_bytes)
        for arcname, path in members.items():
            if arcname.startswith("src/") and arcname.endswith((".js", ".mjs")):
                archive.writestr(arcname, version_imports(path.read_text(encoding="utf-8"), version))
            else:
                archive.write(path, arcname)
    with zipfile.ZipFile(DIST / "module.zip") as archive:
        if archive.namelist()[0] != "module.json":
            fail("module.json is not the first archive entry")
        if archive.read("module.json") != manifest_bytes:
            fail("archived module.json differs from dist/module.json")
    print(f"Built {tag}: dist/module.json and dist/module.zip ({len(members) + 1} files)")


if __name__ == "__main__":
    main(sys.argv)
