import { describe, expect, it } from 'vitest';
import { fitPlacement, footprint, shockwaveCells } from './footprint';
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

  it('meteor: 3x3 centered on the anchor, row-major', () => {
    expect(footprint(meteor(3, 4))).toEqual({
      cells: [
        at(2, 3),
        at(2, 4),
        at(2, 5),
        at(3, 3),
        at(3, 4),
        at(3, 5),
        at(4, 3),
        at(4, 4),
        at(4, 5),
      ],
      fits: true,
    });
  });

  it('meteor: clipped at the edges like rain, and still fits', () => {
    expect(footprint(meteor(0, 0))).toEqual({
      cells: [at(0, 0), at(0, 1), at(1, 0), at(1, 1)],
      fits: true,
    });
    expect(footprint(meteor(11, 11)).cells).toEqual([
      at(10, 10),
      at(10, 11),
      at(11, 10),
      at(11, 11),
    ]);
    expect(footprint(meteor(11, 11)).fits).toBe(true);
    expect(footprint(meteor(0, 6)).cells).toHaveLength(6);
  });

  it('meteor: an anchor off the board does not fit', () => {
    expect(footprint(meteor(12, 0))).toEqual({ cells: [], fits: false });
    expect(footprint(meteor(0, -1))).toEqual({ cells: [], fits: false });
  });

  it('meteor shockwave: the ring at distance 2, clipped, row-major', () => {
    const ring = shockwaveCells({ row: 5, col: 5 });
    expect(ring).toHaveLength(16);
    expect(ring[0]).toBe(at(3, 3));
    expect(ring[15]).toBe(at(7, 7));
    // No crater cell and no center in it.
    const crater = new Set(footprint(meteor(5, 5)).cells);
    for (const i of ring) expect(crater.has(i)).toBe(false);
    // Distance exactly 2 in the Chebyshev sense.
    for (const i of ring) {
      const d = Math.max(
        Math.abs(Math.floor(i / 12) - 5),
        Math.abs((i % 12) - 5)
      );
      expect(d).toBe(2);
    }
    expect(shockwaveCells({ row: 0, col: 0 })).toEqual([
      at(0, 2),
      at(1, 2),
      at(2, 0),
      at(2, 1),
      at(2, 2),
    ]);
    expect(shockwaveCells({ row: 12, col: 0 })).toEqual([]);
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
    // The Meteor is clipped by the engine, so it never moves.
    expect(fitPlacement('meteor', 11, 11)).toEqual(meteor(11, 11));
    expect(fitPlacement('meteor', 11, 3)).toEqual(meteor(11, 3));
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
