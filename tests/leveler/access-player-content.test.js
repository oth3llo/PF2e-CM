import { describe, test, it, beforeEach, afterEach, beforeAll, afterAll, expect, jest } from './_harness.js';
// PF2e-CM: first test only; the others use Leveler's character wizard loaders (UI), not ported.
import { getCompendiumKeysForCategory } from '../../scripts/core/leveler/compendiums/catalog.js';
import { canCurrentUserAddCustomFeats } from '../../scripts/core/leveler/access/player-content.js';

describe('player content restrictions', () => {
  afterEach(() => {
    game.user.isGM = true;
  });

  test('restricts compendium sources for non-GM users when player source limits are enabled', () => {
    game.user.isGM = false;
    globalThis._testSettings = {
      'pf2e-leveler': {
        customCompendiums: {
          feats: ['custom.allowed', 'custom.blocked'],
        },
        restrictPlayerCompendiumAccess: true,
        playerCompendiumAccess: {
          enabled: true,
          selections: {
            feats: ['pf2e.feats-srd', 'custom.allowed'],
          },
        },
      },
    };

    expect(getCompendiumKeysForCategory('feats')).toEqual([
      'pf2e.feats-srd',
      'custom.allowed',
    ]);
  });
});
