import { describe, expect, it } from 'vitest';
import { DAYS, DAY_ONE, DEMO_DAY_ID, getDay } from './days';
import { simulate, validateDay } from './sim';
import type { Placement } from './sim';

const spark = (row: number, col: number): Placement => ({
  tool: 'spark',
  row,
  col,
});
const dozer = (
  row: number,
  col: number,
  orientation: 'h' | 'v'
): Placement => ({
  tool: 'bulldozer',
  row,
  col,
  orientation,
});
const wind = (dir: 'N' | 'E' | 'S' | 'W'): Placement => ({ tool: 'wind', dir });

function passes(placements: Placement[]): boolean {
  const r = simulate(DAY_ONE, placements);
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.stats.mission.passed;
}

/** All Bulldozer placements that fit on the board. */
function allDozers(): Placement[] {
  const out: Placement[] = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 12; col++) {
      if (col <= 9) out.push(dozer(row, col, 'h'));
      if (row <= 9) out.push(dozer(row, col, 'v'));
    }
  }
  return out;
}

function allSparks(): Placement[] {
  const out: Placement[] = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 12; col++) out.push(spark(row, col));
  }
  return out;
}

describe('DAY_ONE', () => {
  it('is a well formed day', () => {
    expect(validateDay(DAY_ONE)).toEqual([]);
  });

  it('has its road on every row, so it runs from the top edge to the bottom edge', () => {
    for (const row of DAY_ONE.map) expect(row.charAt(5)).toBe('=');
  });

  it('draws its water as rivers and lakes: never a single cell', () => {
    const water = (r: number, c: number) => DAY_ONE.map[r]?.charAt(c) === '~';
    const seen = new Set<number>();
    const bodies: number[] = [];
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 12; c++) {
        if (!water(r, c) || seen.has(r * 12 + c)) continue;
        let size = 0;
        const todo: [number, number][] = [[r, c]];
        seen.add(r * 12 + c);
        while (todo.length > 0) {
          const [cr, cc] = todo.pop() ?? [0, 0];
          size++;
          for (const [dr, dc] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ] as const) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr < 0 || nc < 0 || nr > 11 || nc > 11) continue;
            if (!water(nr, nc) || seen.has(nr * 12 + nc)) continue;
            seen.add(nr * 12 + nc);
            todo.push([nr, nc]);
          }
        }
        bodies.push(size);
      }
    }
    expect(bodies.length).toBeGreaterThan(0);
    for (const size of bodies) expect(size).toBeGreaterThanOrEqual(3);
  });

  it('is solvable: Spark west, Wind east, Bulldozer cutting the path to the Hospital', () => {
    const r = simulate(DAY_ONE, [spark(6, 3), wind('E'), dozer(2, 9, 'v')]);
    if (!r.ok) throw new Error(r.errors.join('; '));
    expect(r.stats.mission).toMatchObject({
      current: 3,
      target: 3,
      passed: true,
      survivorsLost: 0,
    });
    expect(r.stats.missionBonus).toBe(50);
    expect(r.stats.capped).toBe(false);
  });

  it('has a second way: Spark east, Wind west', () => {
    expect(passes([spark(6, 6), wind('W'), dozer(2, 9, 'v')])).toBe(true);
  });

  it('the two ways have exactly 8 Bulldozer placements each', () => {
    for (const [sp, dir] of [
      [spark(6, 3), 'E'],
      [spark(6, 6), 'W'],
    ] as const) {
      const winners = allDozers().filter((d) => passes([sp, wind(dir), d]));
      expect(winners).toHaveLength(8);
    }
  });

  it('without the Bulldozer the Hospital burns: 3 tanks destroyed, mission fails', () => {
    const r = simulate(DAY_ONE, [spark(6, 3), wind('E')]);
    if (!r.ok) throw new Error(r.errors.join('; '));
    expect(r.stats.mission).toMatchObject({
      current: 3,
      passed: false,
      survivorsLost: 1,
    });
  });

  it('a Bulldozer on the Hospital does not pass: ruins do not survive', () => {
    expect(passes([spark(6, 3), wind('E'), dozer(3, 10, 'v')])).toBe(false);
  });

  it('a Bulldozer on the chain of trees stops the fire before Tank 3', () => {
    expect(passes([spark(6, 3), wind('E'), dozer(4, 8, 'v')])).toBe(false);
  });

  it('does not pass with nothing, or with Wind or Bulldozer alone', () => {
    expect(passes([])).toBe(false);
    for (const dir of ['N', 'E', 'S', 'W'] as const) {
      expect(passes([wind(dir)])).toBe(false);
    }
    for (const d of allDozers()) expect(passes([d])).toBe(false);
  });

  it('does not pass without Wind: no Spark and Bulldozer pair wins', () => {
    for (const s of allSparks()) {
      expect(passes([s])).toBe(false);
      for (const d of allDozers()) {
        if (passes([s, d])) throw new Error('won without wind');
      }
    }
  }, 60_000);

  it('does not pass without the Bulldozer: no Spark and Wind pair wins', () => {
    for (const s of allSparks()) {
      for (const dir of ['N', 'E', 'S', 'W'] as const) {
        expect(passes([s, wind(dir)])).toBe(false);
      }
    }
  });
});

describe('the catalog', () => {
  it('has the demo day, which the demo post uses', () => {
    expect(getDay(DEMO_DAY_ID)).toBe(DAY_ONE);
  });

  it('keys every day by its own id, and every day is well formed', () => {
    for (const [key, day] of Object.entries(DAYS)) {
      expect(day.id).toBe(key);
      expect(validateDay(day)).toEqual([]);
    }
  });

  it('only finds days it really has', () => {
    expect(getDay('missing')).toBeUndefined();
    expect(getDay('constructor')).toBeUndefined();
  });
});
