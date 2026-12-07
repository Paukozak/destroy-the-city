// Which cells a tool placement covers. The engine uses it to apply tools, the client uses it
// to draw the preview. One function, so the preview can never differ from what happens.

import { indexOf, inBounds, squareAround } from './grid';
import { GRID_SIZE } from './types';
import type { Orientation, Placement, ToolKind } from './types';

export interface Footprint {
  /** Cell indexes covered, row-major, clipped to the board. Empty for Wind. */
  readonly cells: readonly number[];
  /**
   * True if the placement is geometrically valid: the anchor is on the board and a
   * Bulldozer line is complete. Rain and Meteor may be clipped at the edges and still fit.
   */
  readonly fits: boolean;
}

function shape(cells: readonly (readonly [number, number])[]): Footprint {
  const inside = cells
    .filter(([r, c]) => inBounds(r, c))
    .map(([r, c]) => indexOf(r, c));
  return { cells: inside, fits: inside.length === cells.length };
}

export function footprint(p: Placement): Footprint {
  switch (p.tool) {
    case 'wind':
      return { cells: [], fits: true };
    case 'spark':
      return shape([[p.row, p.col]]);
    case 'rain': {
      if (!inBounds(p.row, p.col)) return { cells: [], fits: false };
      return {
        cells: squareAround(indexOf(p.row, p.col), 1, true),
        fits: true,
      };
    }
    case 'meteor': {
      // The 3x3 crater, centered on the tapped cell and clipped at the edges, like Rain.
      if (!inBounds(p.row, p.col)) return { cells: [], fits: false };
      return {
        cells: squareAround(indexOf(p.row, p.col), 1, true),
        fits: true,
      };
    }
    case 'bulldozer': {
      const step =
        p.orientation === 'h' ? ([0, 1] as const) : ([1, 0] as const);
      return shape(
        [0, 1, 2].map(
          (k) => [p.row + k * step[0], p.col + k * step[1]] as const
        )
      );
    }
  }
}

/**
 * The Meteor's shockwave: the ring of cells at distance 2 from the impact cell (the cells
 * around the 3x3 crater), clipped at the board edges, row-major. It is only a ring of cells:
 * the engine decides which of them ignite.
 */
export function shockwaveCells(p: { row: number; col: number }): number[] {
  if (!inBounds(p.row, p.col)) return [];
  const center = indexOf(p.row, p.col);
  const crater = new Set(squareAround(center, 1, true));
  return squareAround(center, 2, true).filter((i) => !crater.has(i));
}

/** Tools that are placed on a cell. Wind only has a direction. */
export type CellTool = Exclude<ToolKind, 'wind'>;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Interface helper: the player taps the cell they want to hit, this moves the anchor just
 * enough for the whole footprint to fit on the board. The tapped cell is always inside the
 * returned footprint. The engine still rejects invalid placements, this never replaces that.
 * - spark: the tapped cell.
 * - rain: centered on the tapped cell (the engine clips it at the edges).
 * - meteor: centered on the tapped cell (the engine clips it at the edges).
 * - bulldozer: the tapped cell is the start of the line, moved back at the far edge.
 */
export function fitPlacement(
  tool: CellTool,
  row: number,
  col: number,
  orientation: Orientation = 'h'
): Placement {
  const r = clamp(row, 0, GRID_SIZE - 1);
  const c = clamp(col, 0, GRID_SIZE - 1);
  switch (tool) {
    case 'spark':
      return { tool: 'spark', row: r, col: c };
    case 'rain':
      return { tool: 'rain', row: r, col: c };
    case 'meteor':
      return { tool: 'meteor', row: r, col: c };
    case 'bulldozer':
      return orientation === 'h'
        ? {
            tool: 'bulldozer',
            row: r,
            col: Math.min(c, GRID_SIZE - 3),
            orientation,
          }
        : {
            tool: 'bulldozer',
            row: Math.min(r, GRID_SIZE - 3),
            col: c,
            orientation,
          };
  }
}
