# Regelvarianten im Planer (Stand 23.12.2026)

| Variante | Quelle in PF2e 8.7.2 | Planer | Schreiben auf den Bogen |
|---|---|---|---|
| Free Archetype | PF2e-Einstellung `freeArchetypeVariant` (nur dort schaltbar) | Platz auf geraden Stufen | ja, über den Stufenaufstieg (`archetype-<Stufe>`, PF2e-Gruppe `archetype`) |
| Gradual Boosts | PF2e-Einstellung `gradualBoostsVariant` (nur dort schaltbar) | Boost-Plätze, Satzregel | ja, über den Stufenaufstieg: ein Boost je Stufe in den Eimer der Gruppe (Schlüssel 5, 10, 15, 20; PF2e 8.7.2 `character/document.ts`). Frühere Boosts der Gruppe müssen am Bogen stehen, sonst sperrt der Aufstieg (`boosts-gap`). |
| Ancestry Paragon | keine Systemeinstellung | Weltoption `ancestryParagon` (GM-Schalter, Standard aus); Zusatzplätze 1, 3, 7, 11, 15, 19 (insgesamt 11 Abstammungstalente), Regeltext GM Core | ja, über den Stufenaufstieg: Ablageort `ancestryParagon-<Stufe>`, wenn der GM in PF2e einen Kampagnen-Talentabschnitt mit dieser ID angelegt hat, sonst `bonus-<Stufe>` |
| Mythic | `campaign.mythic` (disabled, enabled, variant-tiers) | Platz "Berufung" auf 1, Talente auf 2, 4 ... 20, Schicksal auf 12 (nach `feats/collection.ts`); Stufenmodus ohne GM-Stufe nur als `tier` markiert | nein |
| Automatic Bonus Progression | `automaticBonusVariant` | Kacheln "Fertigkeits-Potenz" (Stufen 3, 6, 9, 13, 15, 17, 20) und "Attributs-Apex" (17), Wahl in eigenem Nutzer-Flag `abp-<id>` (`abp-plan.mjs`, `abp-ui.mjs`) | nein |
| Dual Class | keine Systemeinstellung | Weltoption `dualClass`; zweite Klasse im Plan (Nutzer-Flag `dual-<id>`, `dual-plan.mjs`), Kachel auf Stufe 1; Klassentalente beider Klassen, übrige Talente und Steigerungen nur einmal pro Stufe; Regeln ungeprüft | nein |

Prüfung der Zahlen: Ancestry Paragon und ABP-Tabelle stehen im GM-Core-Journal der PF2e-Pakete, ABP-Stufen (Angriff 2/10/16, Verteidigung 5/11/18, Wahrnehmung 7/13/19, Rettungswurf 8/14/20) im Systemcode, Apex `max(mod+1, 4)` ebenfalls. PF2e wendet Fertigkeits-Potenz und Verheerende Angriffe nicht an: der Bogen zeigt sie nie.
Dual Class steht nicht im GM Core (Remaster). Der Regeltext der GMG war nicht erreichbar (Host 2e.aonsrd.com nicht erlaubt); die Kernfunktion folgt Zusammenfassungen aus Suchtreffern und ist als `verified:false` markiert. Offen: Schlüsselattribut beider Klassen.
Neue Logik: `src/variants.mjs`, Tests `tests/variants.test.mjs` (Namen `VAR-*`).

Schalter: Free Archetype und Gradual Boosts gibt es nur als PF2e-Welteinstellung (Variantenregeln); das Modul liest sie und hat keinen zweiten Schalter, damit sich beide nicht widersprechen (bei Gradual Boosts würde PF2e Boosts verwerfen, die zum falschen Modus gespeichert sind: `allowedBoosts` in `character/document.ts`). Paragon und Dual Class haben keine PF2e-Einstellung und deshalb die Modul-Schalter.
Stufenaufstieg schreibt weiterhin nur hinter der Welteinstellung `writeLevelUp` (Standard aus).
