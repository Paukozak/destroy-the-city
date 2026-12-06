import { describe, expect, it } from 'vitest';
import { fitPlacement, footprint } from './footprint';
import {
  at,
  bulldozer,
  dayOf,
  meteor,
  rain,
  run,
  spark,
  wind,
} from './testkit';
import { validatePlacements } from './validate';
import { GRID_SIZE } from './types';
import type { Orientation } from './types';
import type { CellTool } from './footprint';

const CELL_TOOLS: CellTool[] = ['spark', 'meteor', 'rain', 'bulldozer'];
const ORIENTATIONS: Orientation[] = ['h', 'v'];

describe('footprint', () => {
  it('spark: the cell itself', () => {
    expect(footprint(spark(3, 4))).toEqual({ cells: [at(3, 4)], fits: true });
  });

  it('meteor: 2x2 with the top-left at the anchor, row-major', () => {
    expect(footprint(meteor(3, 4))).toEqual({
      cells: [at(3, 4), at(3, 5), at(4, 4), at(4, 5)],
      fits: true,
    });
  });

  it('meteor: does not fit at the last row or column', () => {
    expect(footprint(meteor(11, 0)).fits).toBe(false);
    expect(footprint(meteor(0, 11)).fits).toBe(false);
    expect(footprint(meteor(10, 10)).fits).toBe(true);
    // The cells that are on the board are still listed.
    expect(footprint(meteor(11, 11)).cells).toEqual([at(11, 11)]);
  });

  it('rain: 3x3 centered on the anchor', () => {
    const f = footprint(rain(5, 5));
    expect(f.fits).toBe(true);
    expect(f.cells).toHaveLength(9);
    expect(f.cells[0]).toBe(at(4, 4));
    expect(f.cells[8]).toBe(at(6, 6));
  });

  it('rain: clipped at the edges but still fits', () => {
    expect(footprint(rain(0, 0))).toEqual({
      cells: [at(0, 0), at(0, 1), at(1, 0), at(1, 1)],
      fits: true,
    });
    expect(footprint(rain(11, 5)).cells).toHaveLength(6);
  });

  it('bulldozer: 3 cells to the right (h) or down (v) from the anchor', () => {
    expect(footprint(bulldozer(2, 3, 'h'))).toEqual({
      cells: [at(2, 3), at(2, 4), at(2, 5)],
      fits: true,
    });
    expect(footprint(bulldozer(2, 3, 'v'))).toEqual({
      cells: [at(2, 3), at(3, 3), at(4, 3)],
      fits: true,
    });
  });

  it('bulldozer: does not fit when the line leaves the board', () => {
    expect(footprint(bulldozer(0, 10, 'h')).fits).toBe(false);
    expect(footprint(bulldozer(0, 9, 'h')).fits).toBe(true);
    expect(footprint(bulldozer(10, 0, 'v')).fits).toBe(false);
    expect(footprint(bulldozer(9, 0, 'v')).fits).toBe(true);
  });

  it('wind: no cells, always fits', () => {
    expect(footprint(wind('N'))).toEqual({ cells: [], fits: true });
  });

  it('an anchor outside the board does not fit', () => {
    expect(footprint(spark(-1, 0)).fits).toBe(false);
    expect(footprint(rain(0, 12)).fits).toBe(false);
  });
});

describe('footprint matches what the engine really does', () => {
  const FULL = Array.from({ length: GRID_SIZE }, () => 'tttttttttttt');

  it('meteor: the destroyed cells are the footprint', () => {
    for (const [row, col] of [
      [0, 0],
      [5, 5],
      [10, 10],
      [3, 10],
    ] as const) {
      const p = meteor(row, col);
      const r = run(FULL, [p]);
      expect([...r.frame(0).events.destroyed]).toEqual([...footprint(p).cells]);
    }
  });

  it('rain: the wetted cells are the footprint', () => {
    for (const [row, col] of [
      [0, 0],
      [5, 5],
      [11, 11],
      [0, 6],
    ] as const) {
      const p = rain(row, col);
      const r = run(FULL, [p]);
      expect([...r.frame(0).events.wetted]).toEqual([...footprint(p).cells]);
    }
  });

  it('bulldozer: the bulldozed cells are the footprint', () => {
    for (const o of ORIENTATIONS) {
      for (const [row, col] of [
        [0, 0],
        [4, 7],
        [9, 9],
      ] as const) {
        const p = bulldozer(row, col, o);
        const r = run(FULL, [p]);
        expect([...r.frame(0).events.bulldozed]).toEqual([
          ...footprint(p).cells,
        ]);
      }
    }
  });
});

describe('fitPlacement (interface helper)', () => {
  it('keeps the tapped cell as the anchor when everything fits', () => {
    expect(fitPlacement('spark', 5, 6)).toEqual(spark(5, 6));
    expect(fitPlacement('rain', 5, 6)).toEqual(rain(5, 6));
    expect(fitPlacement('meteor', 5, 6)).toEqual(meteor(5, 6));
    expect(fitPlacement('bulldozer', 5, 6, 'h')).toEqual(bulldozer(5, 6, 'h'));
    expect(fitPlacement('bulldozer', 5, 6, 'v')).toEqual(bulldozer(5, 6, 'v'));
  });

  it('moves the anchor back at the right and bottom edges', () => {
    expect(fitPlacement('meteor', 11, 11)).toEqual(meteor(10, 10));
    expect(fitPlacement('meteor', 11, 3)).toEqual(meteor(10, 3));
    expect(fitPlacement('bulldozer', 4, 11, 'h')).toEqual(bulldozer(4, 9, 'h'));
    expect(fitPlacement('bulldozer', 4, 10, 'h')).toEqual(bulldozer(4, 9, 'h'));
    expect(fitPlacement('bulldozer', 11, 4, 'v')).toEqual(bulldozer(9, 4, 'v'));
  });

  it('does not move a bulldozer along the axis it does not run on', () => {
    expect(fitPlacement('bulldozer', 11, 4, 'h')).toEqual(
      bulldozer(11, 4, 'h')
    );
    expect(fitPlacement('bulldozer', 4, 11, 'v')).toEqual(
      bulldozer(4, 11, 'v')
    );
  });

  it('clamps taps outside the board', () => {
    expect(fitPlacement('spark', -3, 40)).toEqual(spark(0, 11));
  });

  it('for every tool, orientation and tapped cell: it fits, contains the tapped cell, and the engine accepts it', () => {
    const day = dayOf([]);
    for (const tool of CELL_TOOLS) {
      for (const orientation of ORIENTATIONS) {
        for (let row = 0; row < GRID_SIZE; row++) {
          for (let col = 0; col < GRID_SIZE; col++) {
            const p = fitPlacement(tool, row, col, orientation);
            const f = footprint(p);
            expect(f.fits).toBe(true);
            expect(f.cells).toContain(at(row, col));
            expect(validatePlacements(day, [p])).toEqual([]);
          }
        }
      }
    }
  });
});
