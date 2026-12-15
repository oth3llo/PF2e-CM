# PF2e Character Manager

Technisches Startgeruest fuer die Installation und Aktualisierung eines Foundry-VTT-Moduls.

**Noch kein mobiler Character Manager:** Das Modul meldet beim Laden lediglich seinen Start in der Browserkonsole. Es implementiert weder Setup, Charaktererkennung, Logout noch Warnungsunterdrueckung.

## Installation

Nach dem ersten **oeffentlichen** GitHub Release (`v0.1.0`) in Foundry unter **Setup > Add-on Modules > Install Module > Manifest URL** eingeben:

https://github.com/oth3llo/PF2e-CM/releases/latest/download/module.json

Das Release muss die Assets `module.json` und `module.zip` enthalten.

## Erstes Release

1. Inhalt dieses Ordners ins Repository `oth3llo/PF2e-CM` committen und nach `main` pushen.
2. In GitHub Actions sicherstellen, dass der Workflow Schreibberechtigungen fuer Releases besitzt.
3. Einen Tag `v0.1.0` erstellen und pushen. Der Workflow veroeffentlicht die Paketdateien.
4. Release-Assets kontrollieren, Manifest-URL im Browser pruefen und danach in einer **separaten Foundry-Testwelt** installieren.
5. Fuer ein Update eine hoehere Version taggen, z. B. `v0.1.1`. Foundry liest das stabile Manifest und erkennt anhand der Version das Update.

Bei unveraendertem Versionswert wird kein normales Update ausgeloest. Bereits veroeffentlichte Tags und Assets nicht stillschweigend austauschen.

## Lokaler Paket-Test

```sh
python3 tools/build_release.py v0.1.0
unzip -t dist/module.zip
```

Die Archivwurzel enthaelt `module.json`, wie von Foundry erwartet.
