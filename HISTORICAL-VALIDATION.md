# Historical validation, v0.7.2

## Player behavior
The automatic rule check is internal. Feat names are normal (selectable) or red (blocked). Entries expand in place, including blocked entries. Unknown prerequisites are blocked as well as confirmed unmet prerequisites. Neither can be saved; the reason can be read in the description. A full-document recheck prevents stale index metadata from authorizing selection. The new picker applies to planned feats and retraining, not yet all compendium pickers.

## Historical state
The original recorded ancestry/background/class boosts, free creation boosts, and level boost groups are replayed in chronological order. Partial boosts at +4 and gradual schedules are supported where known. Baseline reconstruction is compared to native actor ability values before using changed projections. Missing history, ambiguous gradual order, manual values and apex effects may prevent verification. Skill drafts and known training metadata support a limited projection, not complete historical ranks or grants. A class change does not yet rebuild all slots.

The embedded Leveler parser/checker remains lazily loaded. Three-valued prerequisite evaluation preserves alternatives and unknowns. Known invalid upstream choices are not treated as fulfilled prerequisites. Conflicts are shown on later levels without deleting decisions. Uncertain grant and campaign requirements remain uncertain. The full Leveler build-state, validator and application manager are not integrated. No changes are written to the active actor.

## Verification
See tests/results.txt. Browser fixtures use simulated Foundry documents and real module imports; native Foundry 14.371 / PF2e 8.7.2, German translation module and iPhone acceptance remain required. Native compendium performance has not been measured. No additional Leveler installation is needed.
