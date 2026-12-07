// Every catalog day has an intended solution that really wins. Fast: one simulation per day.
// The exhaustive search (every combination) is `npm run validate-days`.

import { describe, expect, it } from 'vitest';
import { DAYS, DAY_IDS } from '../../src/shared/days';
import {
  LOADOUT_SIZE,
  simulate,
  validateDay,
  validatePlacements,
} from '../../src/shared/sim';
import { SOLUTIONS } from './index';

describe('the catalog', () => {
  it('has days 001, 002, ... with no gaps, in order', () => {
    expect(DAY_IDS).toEqual(
      DAY_IDS.map((_, i) => String(i + 1).padStart(3, '0'))
    );
    expect(DAY_IDS.length).toBeGreaterThanOrEqual(5);
  });

  for (const id of DAY_IDS) {
    const day = DAYS[id];
    if (day === undefined) continue;

    describe(`day ${id}`, () => {
      it('is well formed, with a title, a hint and 3 distinct tools', () => {
        expect(validateDay(day)).toEqual([]);
        expect(day.title).toMatch(/^[A-Z0-9 ]{3,20}$/);
        expect(day.hint.length).toBeGreaterThan(0);
        expect(day.hint.length).toBeLessThanOrEqual(60);
        expect(day.loadout).toHaveLength(LOADOUT_SIZE);
        expect(new Set(day.loadout).size).toBe(LOADOUT_SIZE);
      });

      it('has one connected road network', () => {
        const roads = new Set<number>();
        day.map.forEach((row, r) =>
          [...row].forEach((ch, c) => {
            if (ch === '=') roads.add(r * 12 + c);
          })
        );
        expect(roads.size).toBeGreaterThanOrEqual(12);
        const seen = new Set<number>();
        const todo = [roads.values().next().value as number];
        while (todo.length > 0) {
          const at = todo.pop() as number;
          if (seen.has(at) || !roads.has(at)) continue;
          seen.add(at);
          const r = Math.floor(at / 12);
          const c = at % 12;
          if (r > 0) todo.push(at - 12);
          if (r < 11) todo.push(at + 12);
          if (c > 0) todo.push(at - 1);
          if (c < 11) todo.push(at + 1);
        }
        expect(seen.size).toBe(roads.size);
      });

      it('has an intended solution that wins', () => {
        const entry = SOLUTIONS[id];
        expect(entry).toBeDefined();
        const placements = [...(entry?.solution ?? [])];
        expect(validatePlacements(day, placements)).toEqual([]);
        const run = simulate(day, placements);
        if (!run.ok) throw new Error(run.errors.join('; '));
        expect(run.stats.mission.passed).toBe(true);
        expect(run.stats.capped).toBe(false);
        expect(run.stats.missionBonus).toBe(50);
      });

      it('is not won by the empty plan', () => {
        const run = simulate(day, []);
        if (!run.ok) throw new Error(run.errors.join('; '));
        expect(run.stats.mission.passed).toBe(false);
      });
    });
  }

  it('has a solution only for days that exist', () => {
    for (const id of Object.keys(SOLUTIONS)) expect(DAYS[id]).toBeDefined();
  });
});
