import { describe, test, it, beforeEach, afterEach, beforeAll, afterAll, expect, jest } from './_harness.js';
import {
  getCampaignFeatSectionIds,
  isDualClassEnabled,
  isFreeArchetypeEnabled,
} from '../../scripts/core/leveler/utils/pf2e-api.js';
import { setModuleSettings } from '../../scripts/core/leveler/context.js';

describe('isDualClassEnabled', () => {
  beforeEach(() => {
    globalThis._testSettings = {};
  });

  // PF2e-CM: Leveler's own world setting is replaced by setModuleSettings (context.js).
  afterEach(() => setModuleSettings({ enableDualClassSupport: true }));

  test('uses only the Leveler dual class support setting', () => {
    globalThis._testSettings = { pf2e: { dualClassVariant: false } };
    setModuleSettings({ enableDualClassSupport: true });

    expect(isDualClassEnabled()).toBe(true);
  });

  test('returns false when Leveler dual class support is disabled', () => {
    setModuleSettings({ enableDualClassSupport: false });

    expect(isDualClassEnabled()).toBe(false);
  });
});

describe('system-aware PF2e API helpers', () => {
  beforeEach(() => {
    globalThis._testSettings = {};
    game.system.id = 'sf2e';
  });

  test('reads variant settings from SF2e when running in SF2e worlds', () => {
    globalThis._testSettings = {
      sf2e: { freeArchetypeVariant: true },
    };

    expect(isFreeArchetypeEnabled()).toBe(true);
  });

  test('reads campaign feat sections from SF2e when running in SF2e worlds', () => {
    globalThis._testSettings = {
      sf2e: {
        campaignFeatSections: [
          { id: 'starfinder-training' },
          { id: '' },
          { id: 'faction' },
        ],
      },
    };

    expect(getCampaignFeatSectionIds()).toEqual(['starfinder-training', 'faction']);
  });
});
