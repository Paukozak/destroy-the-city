import { beforeEach, describe, expect, it } from 'vitest';
import {
  HOW_TO_STEPS,
  hasSeenHowTo,
  markHowToSeen,
  resetHowToForTests,
} from './howto';

const memoryStore = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

const brokenStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('how to play', () => {
  beforeEach(resetHowToForTests);

  it('is shown the first time only', () => {
    const store = memoryStore();
    expect(hasSeenHowTo(store)).toBe(false);
    markHowToSeen(store);
    resetHowToForTests(); // a new page load
    expect(hasSeenHowTo(store)).toBe(true);
  });

  it('survives blocked storage: never throws, shows at most once per load', () => {
    expect(hasSeenHowTo(brokenStore)).toBe(false);
    expect(() => markHowToSeen(brokenStore)).not.toThrow();
    expect(hasSeenHowTo(brokenStore)).toBe(true);
  });

  it('works with no storage at all', () => {
    expect(hasSeenHowTo(null)).toBe(false);
    markHowToSeen(null);
    expect(hasSeenHowTo(null)).toBe(true);
  });

  it('has the 3 short steps', () => {
    expect(HOW_TO_STEPS).toHaveLength(3);
    expect(HOW_TO_STEPS[0]).toBe(
      'FIRE SPREADS TO NEIGHBORS. TREES AND HOUSES BURN.'
    );
  });
});
