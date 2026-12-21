import { describe, test, it, beforeEach, afterEach, beforeAll, afterAll, expect, jest } from './_harness.js';
import { SORCERER } from '../../scripts/core/leveler/classes/sorcerer.js';
import { SUMMONER } from '../../scripts/core/leveler/classes/summoner.js';
import { getRequiredSignatureSpellRanks } from '../../scripts/core/leveler/utils/signature-spells.js';

describe('signature spell requirements', () => {
  test('requires every accessible rank at feature unlock and only newly unlocked ranks later', () => {
    expect(getRequiredSignatureSpellRanks(SORCERER, 3)).toEqual([1, 2]);
    expect(getRequiredSignatureSpellRanks(SORCERER, 5)).toEqual([3]);
    expect(getRequiredSignatureSpellRanks(SORCERER, 6)).toEqual([]);
  });

  test('does not request manual choices for legacy Unlimited Signature Spells', () => {
    expect(getRequiredSignatureSpellRanks(SUMMONER, 3)).toEqual([]);
  });
});
