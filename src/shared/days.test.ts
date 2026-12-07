import { describe, expect, it } from 'vitest';
import {
  DAYS,
  DAY_IDS,
  DEMO_DAY,
  DEMO_DAY_ID,
  LEGACY_DAY_IDS,
  getDay,
} from './days';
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
  const r = simulate(DEMO_DAY, placements);
  // A plan the rules reject (for example a Spark with nothing to light) does not win.
  return r.ok && r.stats.mission.passed;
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

describe('DEMO_DAY', () => {
  it('is a well formed day', () => {
    expect(validateDay(DEMO_DAY)).toEqual([]);
  });

  it('has an L-shaped road: along row 4 from the west edge, then down column 8 to the bottom edge', () => {
    for (let c = 0; c <= 7; c++) expect(DEMO_DAY.map[3]?.charAt(c)).toBe('=');
    for (let r = 3; r <= 11; r++) expect(DEMO_DAY.map[r]?.charAt(7)).toBe('=');
  });

  it('draws its water as rivers and lakes: never a single cell', () => {
    const water = (r: number, c: number) => DEMO_DAY.map[r]?.charAt(c) === '~';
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
    const r = simulate(DEMO_DAY, [spark(7, 4), wind('E'), dozer(2, 9, 'h')]);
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
    expect(passes([spark(7, 9), wind('W'), dozer(2, 9, 'h')])).toBe(true);
  });

  it('the two ways have exactly 5 Bulldozer placements each', () => {
    for (const [sp, dir] of [
      [spark(7, 4), 'E'],
      [spark(7, 9), 'W'],
    ] as const) {
      const winners = allDozers().filter((d) => passes([sp, wind(dir), d]));
      expect(winners).toHaveLength(5);
    }
  });

  it('without the Bulldozer the Hospital burns: 3 tanks destroyed, mission fails', () => {
    const r = simulate(DEMO_DAY, [spark(7, 4), wind('E')]);
    if (!r.ok) throw new Error(r.errors.join('; '));
    expect(r.stats.mission).toMatchObject({
      current: 3,
      passed: false,
      survivorsLost: 1,
    });
  });

  it('a Bulldozer on the Hospital does not pass: ruins do not survive', () => {
    expect(passes([spark(7, 4), wind('E'), dozer(0, 10, 'v')])).toBe(false);
  });

  it('a Bulldozer on the chain of trees stops the fire before Tank 3', () => {
    expect(passes([spark(7, 4), wind('E'), dozer(4, 9, 'v')])).toBe(false);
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
    expect(getDay(DEMO_DAY_ID)).toBe(DEMO_DAY);
  });

  it('keys every day by its own id, and every day is well formed', () => {
    for (const [key, day] of Object.entries(DAYS)) {
      expect(day.id).toBe(key);
      expect(validateDay(day)).toEqual([]);
    }
  });

  it('keeps the demo day on the hard Tank and Hospital day', () => {
    expect(DEMO_DAY_ID).toBe('003');
    expect(DEMO_DAY.loadout).toEqual(['spark', 'bulldozer', 'wind']);
  });

  it('still finds the demo day by the id posts had before the catalog', () => {
    expect(LEGACY_DAY_IDS['demo-day-1']).toBe('003');
    expect(getDay('demo-day-1')).toBe(DEMO_DAY);
  });

  it('lists every day id once, in play order', () => {
    expect(DAY_IDS).toEqual(Object.keys(DAYS).sort());
    expect(new Set(DAY_IDS).size).toBe(DAY_IDS.length);
  });

  it('only finds days it really has', () => {
    expect(getDay('missing')).toBeUndefined();
    expect(getDay('constructor')).toBeUndefined();
  });
});

describe('the catalog is varied and looks like a city', () => {
  const days = DAY_IDS.map((id) => {
    const day = DAYS[id];
    if (day === undefined) throw new Error(`missing day ${id}`);
    return day;
  });
  const cells = (day: (typeof days)[number]) => day.map.join('');
  const count = (day: (typeof days)[number], ch: string) =>
    [...cells(day)].filter((c) => c === ch).length;

  it('never repeats a mission type', () => {
    const types = days.map((d) => d.mission.type);
    expect(new Set(types).size).toBe(types.length);
  });

  it('never repeats a loadout', () => {
    const loadouts = days.map((d) => [...d.loadout].sort().join('+'));
    expect(new Set(loadouts).size).toBe(loadouts.length);
  });

  it('uses every tool in at least 2 days, and the Meteor in at least 2', () => {
    for (const tool of ['spark', 'bulldozer', 'rain', 'wind', 'meteor']) {
      const used = days.filter((d) => d.loadout.some((t) => t === tool));
      expect(used.length, tool).toBeGreaterThanOrEqual(2);
    }
  });

  it('gives each day its own street layout', () => {
    const layouts = days.map((d) =>
      [...cells(d)].map((c) => (c === '=' ? '=' : '.')).join('')
    );
    expect(new Set(layouts).size).toBe(layouts.length);
  });

  it('has at least 5 kinds of element, with few houses and few trees', () => {
    for (const day of days) {
      const kinds = new Set(
        [...cells(day)].filter((c) => c !== '.' && c !== '=')
      );
      expect(kinds.size, day.id).toBeGreaterThanOrEqual(5);
      // Houses and trees are shares of the cells that are neither road nor water.
      const base = 144 - count(day, '=') - count(day, '~');
      expect(count(day, 'h') / base, `${day.id} houses`).toBeLessThanOrEqual(
        0.32
      );
      expect(count(day, 't') / base, `${day.id} trees`).toBeLessThanOrEqual(
        0.15
      );
    }
  });

  it('leaves 25% to 35% of the cells empty', () => {
    for (const day of days) {
      const share = count(day, '.') / 144;
      expect(share, day.id).toBeGreaterThanOrEqual(0.25);
      expect(share, day.id).toBeLessThanOrEqual(0.35);
    }
  });

  it('has roads that reach the board edge in 2 places and have no dead ends', () => {
    for (const day of days) {
      const road = (r: number, c: number) => day.map[r]?.charAt(c) === '=';
      let edgeCells = 0;
      for (let r = 0; r < 12; r++) {
        for (let c = 0; c < 12; c++) {
          if (!road(r, c)) continue;
          const onEdge = r === 0 || c === 0 || r === 11 || c === 11;
          if (onEdge) edgeCells++;
          const links =
            Number(road(r - 1, c)) +
            Number(road(r + 1, c)) +
            Number(road(r, c - 1)) +
            Number(road(r, c + 1));
          if (links <= 1)
            expect(onEdge, `${day.id} dead end at ${r},${c}`).toBe(true);
        }
      }
      expect(edgeCells, day.id).toBeGreaterThanOrEqual(2);
    }
  });
});
