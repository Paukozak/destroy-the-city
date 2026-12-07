// Helpers shared by the simulation tests. Not part of the game.

import { simulate } from './simulate';
import { GRID_SIZE } from './types';
import type {
  Cell,
  Day,
  Frame,
  Mission,
  Placement,
  SimStats,
  ToolKind,
} from './types';

/**
 * Builds a full 12x12 map from a few rows drawn at the top-left corner.
 * Missing columns and rows are filled with empty ground. See MAP_CHARS for the legend:
 * . ground, t tree, h house, T tower, H hospital, k tank, D depot, w water tower,
 * = road, ~ pond, # ruins.
 */
export function makeMap(rows: readonly string[]): string[] {
  const map: string[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    map.push((rows[r] ?? '').padEnd(GRID_SIZE, '.'));
  }
  return map;
}

/** Same as makeMap but with a single character set at (row, col) on top of the rows. */
export function withCell(
  map: readonly string[],
  row: number,
  col: number,
  char: string
): string[] {
  return map.map((line, r) =>
    r === row ? line.slice(0, col) + char + line.slice(col + 1) : line
  );
}

export const ALL_TOOLS: readonly ToolKind[] = [
  'spark',
  'meteor',
  'rain',
  'bulldozer',
  'wind',
];

/** The mission does not matter for most tests, so it defaults to "destroy every building". */
export const ANY_MISSION: Mission = { type: 'destroyPercent', percent: 100 };

export function dayOf(
  rows: readonly string[],
  mission: Mission = ANY_MISSION
): Day {
  return { id: 'test', map: makeMap(rows), loadout: ALL_TOOLS, mission };
}

export interface Run {
  readonly frames: readonly Frame[];
  readonly stats: SimStats;
  readonly last: Frame;
  /** Cell at (row, col) in the frame of `tick`. Defaults to the final frame. */
  cell(row: number, col: number, tick?: number): Cell;
  frame(tick: number): Frame;
}

export function run(
  rows: readonly string[],
  placements: readonly Placement[],
  mission: Mission = ANY_MISSION
): Run {
  return runDay(dayOf(rows, mission), placements);
}

/** The errors simulate() gives for a plan, or an empty list if it is accepted. */
export function errorsOf(
  rows: readonly string[],
  placements: readonly Placement[],
  mission: Mission = ANY_MISSION
): string[] {
  const result = simulate(dayOf(rows, mission), placements);
  return result.ok ? [] : [...result.errors];
}

export function runDay(day: Day, placements: readonly Placement[]): Run {
  const result = simulate(day, placements);
  if (!result.ok)
    throw new Error(`simulate failed: ${result.errors.join('; ')}`);
  const frames = result.frames;
  const frame = (tick: number): Frame => {
    const f = frames[tick];
    if (f === undefined) throw new Error(`no frame for tick ${tick}`);
    return f;
  };
  const last = frame(frames.length - 1);
  const cell = (row: number, col: number, tick?: number): Cell => {
    const c = (tick === undefined ? last : frame(tick)).cells[
      row * GRID_SIZE + col
    ];
    if (c === undefined) throw new Error(`no cell at (${row}, ${col})`);
    return c;
  };
  return { frames, stats: result.stats, last, cell, frame };
}

export function spark(row: number, col: number): Placement {
  return { tool: 'spark', row, col };
}
export function meteor(row: number, col: number): Placement {
  return { tool: 'meteor', row, col };
}
export function rain(row: number, col: number): Placement {
  return { tool: 'rain', row, col };
}
export function bulldozer(
  row: number,
  col: number,
  orientation: 'h' | 'v'
): Placement {
  return { tool: 'bulldozer', row, col, orientation };
}
export function wind(dir: 'N' | 'E' | 'S' | 'W'): Placement {
  return { tool: 'wind', dir };
}

/** Index of (row, col). */
export function at(row: number, col: number): number {
  return row * GRID_SIZE + col;
}

export function countWet(frame: Frame): number {
  return frame.cells.filter((c) => c.wet).length;
}
