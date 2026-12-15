import { describe, test, it, beforeEach, afterEach, beforeAll, afterAll, expect, jest } from './_harness.js';
import { getPlan, hasPlan, exportPlan, importPlan } from '../../scripts/core/leveler/plan/plan-store.js';

describe('Plan Store', () => {
  let mockActor;

  beforeEach(() => {
    mockActor = {
      name: 'Test Character',
      getFlag: jest.fn(),
      setFlag: jest.fn(() => Promise.resolve()),
      update: jest.fn(() => Promise.resolve()),
      unsetFlag: jest.fn(() => Promise.resolve()),
    };
  });

  test('getPlan returns null when no plan exists', () => {
    mockActor.getFlag.mockReturnValue(undefined);
    expect(getPlan(mockActor)).toBeNull();
  });

  test('getPlan returns stored plan', () => {
    const plan = { version: 1, classSlug: 'alchemist' };
    mockActor.getFlag.mockReturnValue(plan);
    expect(getPlan(mockActor)).toBe(plan);
  });

  test('hasPlan returns true when plan exists', () => {
    mockActor.getFlag.mockReturnValue({ version: 1 });
    expect(hasPlan(mockActor)).toBe(true);
  });

  test('hasPlan returns false when no plan', () => {
    mockActor.getFlag.mockReturnValue(undefined);
    expect(hasPlan(mockActor)).toBe(false);
  });

  test('importPlan fills missing optional fields and round-trips exportPlan', () => {
    const plan = importPlan(exportPlan({ version: 1, classSlug: 'fighter', levels: {} }));
    expect(plan).toEqual({ version: 1, classSlug: 'fighter', levels: {}, apparitions: [], dualClassSlug: null });
  });

  test('importPlan rejects a plan without class, levels or version', () => {
    expect(() => importPlan('{"levels":{}}')).toThrow('Invalid plan format');
  });
});
