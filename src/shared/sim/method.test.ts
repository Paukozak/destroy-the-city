import { describe, expect, it } from 'vitest';
import { setupBoard } from './simulate';
import { canLightCell, simulate, validateDay } from './index';
import { parseMap } from './grid';
import {
  bulldozer,
  dayOf,
  errorsOf,
  makeMap,
  meteor,
  rain,
  run,
  spark,
} from './testkit';
import type { Mission } from './types';

const progress = (
  rows: string[],
  placements: Parameters<typeof run>[1],
  mission: Mission
) => run(rows, placements, mission).stats.mission;

describe('controlled demolition', () => {
  it('a flattened Tank does not explode and a flattened Water tower does not flood', () => {
    const r = run(['kDw', 't..'], [bulldozer(0, 0, 'h')]);
    expect(r.stats.demolished).toBe(3);
    expect(r.frames).toHaveLength(1);
    expect(r.frame(0).events.blasts).toEqual([]);
    expect(r.frame(0).events.wetted).toEqual([]);
    expect(r.frame(0).events.ignited).toEqual([]);
  });

  it('gives the element full value in the score', () => {
    const r = run(['kDw'], [bulldozer(0, 0, 'h')]);
    expect(r.stats.baseScore).toBe(3 + 6 + 3);
    expect(r.stats.destroyedByElement).toEqual({
      tank: 1,
      depot: 1,
      watertower: 1,
    });
  });

  it('a bulldozed protected cell does not survive, whatever the method', () => {
    for (const method of ['any', 'burn'] as const) {
      const p = progress(['T...H'], [bulldozer(0, 4, 'v'), spark(0, 0)], {
        type: 'destroyAndSurvive',
        destroy: 'tower',
        survive: 'hospital',
        method,
      });
      expect(p.survivorsLost).toBe(1);
      expect(p.passed).toBe(false);
    }
  });
});

describe('mission method', () => {
  const any: Mission = { type: 'destroyCount', element: 'tree', count: 3 };

  it('defaults to any: fire, explosion, Meteor and Dozer all count', () => {
    expect(progress(['ttt'], [spark(0, 0)], any).current).toBe(3);
    expect(progress(['ttt'], [meteor(0, 1)], any).current).toBe(3);
    expect(progress(['ttt'], [bulldozer(0, 0, 'h')], any).current).toBe(3);
    expect(
      progress(['ttt'], [bulldozer(0, 0, 'h')], { ...any, method: 'any' })
        .current
    ).toBe(3);
  });

  it('burn: only cells that burned down count', () => {
    const burn: Mission = { ...any, method: 'burn' };
    expect(progress(['ttt'], [spark(0, 0)], burn)).toMatchObject({
      current: 3,
      passed: true,
    });
    expect(progress(['ttt'], [bulldozer(0, 0, 'h')], burn).current).toBe(0);
    // The Meteor's 3x3 impact does not count either.
    expect(progress(['ttt'], [meteor(0, 1)], burn).current).toBe(0);
  });

  it('burn: a cell the Meteor shockwave lights and that burns down counts', () => {
    // The impact smashes cols 0-2 of rows 0-2; the shockwave ring (distance 2) lights col 3.
    const r = run(
      ['ttttt', 'ttttt', 'ttttt', 'ttttt', 'ttttt'],
      [meteor(1, 1)],
      {
        type: 'destroyCount',
        element: 'tree',
        count: 1,
        method: 'burn',
      }
    );
    expect(r.stats.mission.current).toBeGreaterThan(0);
    expect(r.stats.cellsDestroyed).toBeGreaterThan(r.stats.mission.current);
  });

  it('burn: a Tank smashed by the Meteor still explodes, and its neighbors that burn count', () => {
    const r = run(['kttt'], [meteor(0, 0)], {
      type: 'destroyCount',
      element: 'tree',
      count: 1,
      method: 'burn',
    });
    // Tank + the tree at col 1 are in the crater; the ring (distance 2) lights col 2.
    expect(r.stats.mission.current).toBeGreaterThanOrEqual(1);
    const tank = progress(['kttt'], [meteor(0, 0)], {
      type: 'destroyAll',
      element: 'tank',
      method: 'burn',
    });
    expect(tank).toMatchObject({ current: 0, passed: false });
  });

  it('burn: a Tank that burns down counts, with its explosion', () => {
    const tank = progress(['kk'], [spark(0, 0)], {
      type: 'destroyAll',
      element: 'tank',
      method: 'burn',
    });
    expect(tank).toMatchObject({ current: 2, passed: true });
  });

  it('burn applies to every destroy-type mission', () => {
    const rows = ['hh=hh'];
    const plan = [bulldozer(0, 0, 'h'), spark(0, 3)];
    const missions: Mission[] = [
      { type: 'destroyAll', element: 'house', method: 'burn' },
      { type: 'destroyPercent', percent: 100, method: 'burn' },
    ];
    for (const m of missions) {
      expect(progress(rows, plan, m).passed).toBe(false);
    }
    expect(
      progress(rows, plan, { type: 'destroyAll', element: 'house' }).passed
    ).toBe(true);
  });

  it('points are the same for both methods', () => {
    const a = run(['hhh'], [bulldozer(0, 0, 'h')], {
      type: 'destroyAll',
      element: 'house',
    });
    const b = run(['hhh'], [bulldozer(0, 0, 'h')], {
      type: 'destroyAll',
      element: 'house',
      method: 'burn',
    });
    expect(a.stats.baseScore).toBe(b.stats.baseScore);
    expect(a.stats.missionBonus).toBe(50);
    expect(b.stats.missionBonus).toBe(0);
  });

  it('the day validator accepts any and burn and rejects anything else', () => {
    const ok = (method: unknown) =>
      validateDay({
        ...dayOf(['hhh']),
        mission: { type: 'destroyAll', element: 'house', method } as Mission,
      }).filter((e) => e.startsWith('mission'));
    expect(ok('any')).toEqual([]);
    expect(ok('burn')).toEqual([]);
    expect(ok(undefined)).toEqual([]);
    expect(ok('explode')[0]).toContain('method');
  });
});

describe('Spark guard', () => {
  it('rejects a Spark on ground, road, water, ruins and wet cells with a clear error', () => {
    for (const rows of [['.'], ['='], ['~'], ['#']]) {
      expect(errorsOf(rows, [spark(0, 0)])[0]).toContain('nothing to light');
    }
    expect(errorsOf(['t'], [rain(0, 0), spark(0, 0)])).toHaveLength(1);
  });

  it('rejects a Spark on a cell the Dozer or the Meteor already destroyed', () => {
    expect(errorsOf(['ttt'], [bulldozer(0, 0, 'h'), spark(0, 1)])).toHaveLength(
      1
    );
    expect(errorsOf(['ttt'], [meteor(0, 0), spark(0, 0)])).toHaveLength(1);
  });

  it('accepts a Spark on any intact, dry flammable cell', () => {
    for (const ch of 'thTHkDw') {
      expect(errorsOf([ch], [spark(0, 0)])).toEqual([]);
    }
  });

  it('is enforced in simulate, so the server refuses it too', () => {
    const result = simulate(dayOf(['.']), [spark(0, 0)]);
    expect(result.ok).toBe(false);
  });

  it('canLightCell gives the same answer, considering the other tools', () => {
    const parsed = parseMap(makeMap(['t.t']));
    if (!('elements' in parsed)) throw new Error('bad map');
    const start = parsed.elements;
    expect(canLightCell(start, [], 0, 0)).toBe(true);
    expect(canLightCell(start, [], 0, 1)).toBe(false);
    expect(canLightCell(start, [rain(0, 0)], 0, 0)).toBe(false);
    expect(canLightCell(start, [meteor(0, 2)], 0, 2)).toBe(false);
    // Outside the board, and a Spark among the others, are ignored safely.
    expect(canLightCell(start, [], 12, 0)).toBe(false);
    expect(canLightCell(start, [spark(0, 0)], 0, 0)).toBe(true);
  });

  it('setupBoard reports the dead Sparks for the solver', () => {
    const parsed = parseMap(makeMap(['t.']));
    if (!('elements' in parsed)) throw new Error('bad map');
    expect(setupBoard(parsed.elements, [spark(0, 1)]).deadSparks).toEqual([1]);
    expect(setupBoard(parsed.elements, [spark(0, 0)]).deadSparks).toEqual([]);
  });
});
