import { describe, expect, it } from 'vitest';
import { simulate } from './simulate';
import {
  bulldozer,
  dayOf,
  makeMap,
  meteor,
  rain,
  spark,
  wind,
} from './testkit';
import { validateDay, validatePlacements } from './validate';
import type { Day, Mission, ToolKind } from './types';

const MAP = ['hhtt', 'tkDh', 'tTwH', 'ttt='];

const goodDay = (
  mission: Mission,
  loadout: ToolKind[] = ['spark', 'meteor', 'rain']
): Day => ({
  ...dayOf(MAP, mission),
  loadout,
});

describe('validateDay', () => {
  it('accepts a well formed day', () => {
    expect(
      validateDay(goodDay({ type: 'destroyAll', element: 'tank' }))
    ).toEqual([]);
    expect(
      validateDay(goodDay({ type: 'destroyCount', element: 'house', count: 3 }))
    ).toEqual([]);
    expect(
      validateDay(goodDay({ type: 'destroyPercent', percent: 60 }))
    ).toEqual([]);
    expect(
      validateDay(
        goodDay({
          type: 'destroyAndSurvive',
          destroy: 'tower',
          survive: 'hospital',
        })
      )
    ).toEqual([]);
  });

  it('rejects "destroy all" on a map without that element', () => {
    const day = goodDay({ type: 'destroyAll', element: 'tank' });
    const noTanks = { ...day, map: makeMap(['hhtt']) };
    expect(validateDay(noTanks)).toEqual([
      'mission: destroyAll tank but the map has none',
    ]);
  });

  it('rejects a count above what the map holds, and a count below 1', () => {
    expect(
      validateDay(goodDay({ type: 'destroyCount', element: 'house', count: 4 }))
    ).toHaveLength(1);
    expect(
      validateDay(goodDay({ type: 'destroyCount', element: 'house', count: 0 }))
    ).toHaveLength(1);
    expect(
      validateDay(
        goodDay({ type: 'destroyCount', element: 'house', count: 1.5 })
      )
    ).toHaveLength(1);
  });

  it('rejects an invalid percent or a map without buildings', () => {
    for (const percent of [0, 101, 12.5]) {
      expect(
        validateDay(goodDay({ type: 'destroyPercent', percent })).length
      ).toBeGreaterThan(0);
    }
    const empty = {
      ...goodDay({ type: 'destroyPercent', percent: 50 }),
      map: makeMap(['ttt']),
    };
    expect(validateDay(empty)).toEqual(['mission: the map has no buildings']);
  });

  it('rejects survive/destroy mistakes', () => {
    const same = goodDay({
      type: 'destroyAndSurvive',
      destroy: 'tower',
      survive: 'tower',
    });
    expect(validateDay(same)).toEqual([
      'mission: destroy and survive must be different elements',
    ]);
    const missing = goodDay({
      type: 'destroyAndSurvive',
      destroy: 'tower',
      survive: 'tree',
    });
    expect(validateDay(missing)).toEqual([]);
    const noHospital = { ...missing, map: makeMap(['T']) };
    expect(validateDay(noHospital)).toEqual([
      'mission: survive tree but the map has none',
    ]);
  });

  it('rejects a mission on an element that cannot be destroyed', () => {
    const bad = goodDay({ type: 'destroyAll', element: 'road' as 'tank' });
    expect(validateDay(bad)).toHaveLength(1);
  });

  it('rejects an unknown mission type', () => {
    const bad = goodDay({ type: 'conquer' } as unknown as Mission);
    expect(validateDay(bad)).toEqual(['mission: unknown type "conquer"']);
  });

  it('rejects a bad map', () => {
    const day = goodDay({ type: 'destroyPercent', percent: 50 });
    expect(validateDay({ ...day, map: ['hh'] })).toContain(
      'map must have 12 rows'
    );
    const badChar = [...makeMap(MAP)];
    badChar[0] = 'X' + (badChar[0] ?? '').slice(1);
    expect(validateDay({ ...day, map: badChar }).join()).toContain(
      'unknown character "X"'
    );
    const short = [...makeMap(MAP)];
    short[3] = 'ttt';
    expect(validateDay({ ...day, map: short }).join()).toContain('map row 3');
  });

  it('needs exactly 3 tools, all known, with a fire source', () => {
    const mission: Mission = { type: 'destroyPercent', percent: 50 };
    expect(validateDay(goodDay(mission, ['spark', 'rain']))).toEqual([
      'loadout must have exactly 3 tools',
    ]);
    expect(
      validateDay(goodDay(mission, ['rain', 'wind', 'bulldozer']))
    ).toEqual(['loadout needs a fire source (spark or meteor)']);
    expect(validateDay(goodDay(mission, ['rain', 'wind', 'meteor']))).toEqual(
      []
    );
    expect(
      validateDay(goodDay(mission, ['spark', 'rain', 'laser' as ToolKind]))
    ).toEqual(['loadout: unknown tool "laser"']);
  });
});

describe('validatePlacements', () => {
  const day = goodDay({ type: 'destroyPercent', percent: 50 }, [
    'spark',
    'meteor',
    'rain',
  ]);

  it('accepts placements inside the loadout and the board, including fewer than 3', () => {
    expect(
      validatePlacements(day, [spark(0, 0), meteor(10, 10), rain(11, 11)])
    ).toEqual([]);
    expect(validatePlacements(day, [spark(0, 0)])).toEqual([]);
    expect(validatePlacements(day, [])).toEqual([]);
  });

  it('rejects a tool the day does not give, or one used twice', () => {
    expect(validatePlacements(day, [wind('N')]).join()).toContain(
      'no more "wind"'
    );
    expect(
      validatePlacements(day, [spark(0, 0), spark(1, 1)]).join()
    ).toContain('no more "spark"');
  });

  it('rejects cells outside the board', () => {
    for (const [row, col] of [
      [-1, 0],
      [0, 12],
      [12, 0],
    ] as const) {
      expect(validatePlacements(day, [spark(row, col)])).toHaveLength(1);
    }
  });

  it('accepts a meteor at any cell of the board (its 3x3 is clipped)', () => {
    for (const [r, c] of [
      [0, 0],
      [11, 0],
      [0, 11],
      [11, 11],
      [5, 5],
    ] as const) {
      expect(validatePlacements(day, [meteor(r, c)])).toEqual([]);
    }
  });

  it('rejects a meteor whose cell is off the board', () => {
    expect(validatePlacements(day, [meteor(12, 0)])).toHaveLength(1);
    expect(validatePlacements(day, [meteor(0, -1)])).toHaveLength(1);
  });

  it('rejects a bulldozer line that does not fit, or without orientation', () => {
    const d = goodDay({ type: 'destroyPercent', percent: 50 }, [
      'spark',
      'bulldozer',
      'wind',
    ]);
    expect(validatePlacements(d, [bulldozer(0, 9, 'h')])).toEqual([]);
    expect(validatePlacements(d, [bulldozer(0, 10, 'h')])).toHaveLength(1);
    expect(validatePlacements(d, [bulldozer(10, 0, 'v')])).toHaveLength(1);
    expect(
      validatePlacements(d, [{ tool: 'bulldozer', row: 0, col: 0 }])
    ).toHaveLength(1);
    expect(validatePlacements(d, [{ tool: 'wind', dir: 'up' }])).toHaveLength(
      1
    );
  });

  it('rejects garbage from an untrusted client', () => {
    expect(validatePlacements(day, 'spark')).toEqual([
      'placements must be an array',
    ]);
    expect(validatePlacements(day, [null])).toHaveLength(1);
    expect(
      validatePlacements(day, [{ tool: 'nuke', row: 0, col: 0 }])
    ).toHaveLength(1);
    expect(
      validatePlacements(day, [{ tool: 'spark', row: 0.5, col: 0 }])
    ).toHaveLength(1);
    expect(
      validatePlacements(day, [{ tool: 'spark', row: '0', col: 0 }])
    ).toHaveLength(1);
  });
});

describe('simulate with invalid input', () => {
  it('returns errors and runs nothing', () => {
    const day = goodDay({ type: 'destroyPercent', percent: 50 });
    expect(simulate(day, [meteor(12, 12)])).toEqual({
      ok: false,
      errors: ['placement 0: (12, 12) is outside the board'],
    });
  });

  it('returns errors for a broken map', () => {
    const day = {
      ...goodDay({ type: 'destroyPercent', percent: 50 }),
      map: ['hh'],
    };
    expect(simulate(day, [])).toEqual({
      ok: false,
      errors: ['map must have 12 rows'],
    });
  });
});
