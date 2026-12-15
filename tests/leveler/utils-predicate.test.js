import { describe, test, it, beforeEach, afterEach, beforeAll, afterAll, expect, jest } from './_harness.js';
import { evaluatePredicate } from '../../scripts/core/leveler/utils/predicate.js';

describe('evaluatePredicate', () => {
  afterEach(() => {
    delete globalThis.game.sf2e;
  });

  test('uses SF2e Predicate when running in an SF2e world', () => {
    game.system.id = 'sf2e';
    const test = jest.fn(() => false);
    globalThis.game.sf2e = {
      Predicate: {
        test,
      },
    };

    expect(evaluatePredicate(['item:trait:tech'], 3, ['item:trait:magic'])).toBe(false);
    expect(test).toHaveBeenCalledWith(['item:trait:tech'], new Set(['item:trait:magic', 'self:level:3']));
  });
});
