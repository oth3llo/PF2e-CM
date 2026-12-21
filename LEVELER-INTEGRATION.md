# PF2e Leveler integration

Upstream: PF2e Leveler 3.13.9, supplied module.zip, MIT (Roi Horowitz). Vendored source files (only import paths and extension changed):

- `constants.js` → `leveler-constants.mjs`
- `prerequisites/matchers.js` → `leveler-prerequisites-matchers.mjs`
- `prerequisites/parsers.js` → `leveler-prerequisites-parsers.mjs`
- `prerequisites/prerequisite-checker.js` → `leveler-prerequisites-prerequisite-checker.mjs`
- `system-support/profiles.js` → `leveler-system-support-profiles.mjs`
- `utils/pf2e-api.js` → `leveler-utils-pf2e-api.mjs`
- `utils/skill-slugs.js` → `leveler-utils-skill-slugs.mjs`

The full upstream licence is included in LICENSE-LEVELER.txt. No upstream entry point, sockets, hooks, application or automatic character update code is run.

## Active runtime integration in 0.7.1

`leveler-adapter.mjs` invokes the actual upstream `parseAllPrerequisiteNodes` and `checkPrerequisites`. The compendium index requests the prerequisite field, and a selected full document is checked again. The plan review reads accessible full feat documents and evaluates both saved future feats and recorded acquired feats/retraining replacements against a level-specific partial state. It excludes the candidate's own feat or slot and excludes later acquired feats with known acquisition levels. Existing flags and the actor are read only. The review does not certify complete eligibility; it reports individual preliminary matches, failures and unknowns. OR/AND alternatives may affect eligibility; a partial result is never an auto-apply permission. The upstream tree is retained in the report object, not used as a proof of complete eligibility. Unknown prerequisites and unavailable source packs are reported. Class, ancestry and similar rebuild choices may invalidate all grants; historical skill and ability checks are therefore intentionally marked unknown when state is not reliable. Future skill/attribute projections are partial and no historical rank is inferred from today's rank. No changes are applied.

## Source audit and next phase

Upstream `scripts/plan/build-state.js` exports `computeBuildState(actor, plan, atLevel)`. Its `computeAttributes` starts from current actor modifiers, and `computeSkillPickerState` starts from current actor ranks by default. `getEffectiveActorFeats` includes current owned feats except those explicitly replaced; it does not itself filter every acquired feat by its original level. The upstream planner also marks imported actors with `hideHistoricalSkillIncreases: true` and supplies a manual imported initial skill dialog (see `scripts/ui/level-planner/index.js`). This matters for unrestricted retroactive house-rule edits: the existing actor is not a guaranteed historical snapshot. The full `computeBuildState` and `validatePlan` pipeline was inspected but not shipped or connected in this release. The next phase must map complete historical level-one and subsequent choices, class registry and granted choices, spells, archetype chains, ancestry access, partial boosts, automatic ranks and variant rules, and rerun against the target PF2e version. No claim of parity with the full Leveler module is made. Leveler 3.13.9 manifest verifies PF2e 8.5.0, not 8.7.2. Live integration still needs acceptance.
