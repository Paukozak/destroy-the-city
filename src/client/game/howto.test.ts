import { beforeEach, describe, expect, it } from 'vitest';
import { ELEMENT_RULES, LOADOUT_SIZE } from '../../shared/sim';
import {
  HOW_TO_FOOTER,
  hardToLight,
  howToSteps,
  partsText,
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

  it('has the 4 short steps and the footer', () => {
    const steps = howToSteps();
    expect(steps).toHaveLength(4);
    expect(steps.map((s) => partsText(s.parts))).toEqual([
      'YOUR GOAL IS THE DAILY MISSION AT THE TOP. DESTROY WHAT IT SAYS, SAVE WHAT IT SAYS.',
      'FIRE JUMPS TO TOUCHING BUILDINGS. TOWERS AND HOSPITALS NEED 2 BURNING NEIGHBORS AT ONCE.',
      'TANKS EXPLODE AFTER BURNING AND LIGHT THE CELLS AROUND THEM.',
      'PICK A TOOL, THEN TOUCH THE MAP TO PLACE IT. USE UP TO 3, THEN PRESS GO.',
    ]);
    expect(partsText(HOW_TO_FOOTER)).toBe(
      'ONE SCORED TRY PER DAY. AFTER THAT, PRACTICE AS MUCH AS YOU WANT.'
    );
    expect(HOW_TO_FOOTER.every((p) => p.hot)).toBe(true);
  });

  it('gives every step an icon and at least one highlighted key word', () => {
    expect(howToSteps().map((s) => s.icon)).toEqual([
      'howTarget0',
      'flame0',
      'howBlast0',
      'bulldozer0',
    ]);
    for (const step of howToSteps()) {
      expect(step.parts.some((p) => p.hot)).toBe(true);
    }
  });

  it('states the neighbor count from the rules, and never a confirm tap', () => {
    const hard = hardToLight();
    expect(hard?.needs).toBe(ELEMENT_RULES.tower.igniteAt);
    expect(hard?.needs).toBe(ELEMENT_RULES.hospital.igniteAt);
    const text = howToSteps()
      .map((s) => partsText(s.parts))
      .join(' ');
    expect(text).toContain(`${hard?.needs} BURNING NEIGHBORS AT ONCE`);
    expect(text).toContain(`UP TO ${LOADOUT_SIZE}`);
    expect(text).not.toMatch(/AGAIN|CONFIRM|TICK|TURN/);
  });
});
