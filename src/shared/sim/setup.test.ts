import { describe, expect, it } from 'vitest';
import { parseMap } from './grid';
import { setupBoard, simulate, simulateStats } from './simulate';
import {
  bulldozer,
  dayOf,
  makeMap,
  meteor,
  rain,
  spark,
  wind,
} from './testkit';
import type { Placement } from './types';

const MAP = makeMap(['.tt.=...', '.hh.=.k.', '.tt.=.tt', '....=...']);

describe('setupBoard', () => {
  const day = dayOf(MAP);
  const parsed = parseMap(day.map);
  if (!('elements' in parsed)) throw new Error('bad map');

  const cases: Placement[][] = [
    [],
    [spark(0, 1)],
    [rain(1, 2), spark(0, 1)],
    [bulldozer(1, 1, 'h'), spark(0, 1)],
    [meteor(1, 1), wind('E')],
    [wind('N'), spark(2, 6)],
  ];

  it.each(cases)('matches frame 0 of simulate (case %#)', (...placements) => {
    const out = simulate(day, placements);
    if (!out.ok) throw new Error(out.errors.join('; '));
    const board = setupBoard(parsed.elements, placements);
    expect(board.cells).toEqual(out.frames[0]?.cells);
  });
  it.each(cases)(
    'simulateStats equals the stats of simulate (case %#)',
    (...placements) => {
      const out = simulate(day, placements);
      if (!out.ok) throw new Error(out.errors.join('; '));
      expect(simulateStats(day, parsed.elements, placements)).toEqual(
        out.stats
      );
    }
  );

  it('reports the wind directions', () => {
    expect(setupBoard(parsed.elements, [wind('E')]).winds).toEqual(['E']);
    expect(setupBoard(parsed.elements, [spark(0, 1)]).winds).toEqual([]);
  });
});
