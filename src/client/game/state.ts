// Planning state of the board: which tool is picked, the preview, and the placements so far.
// Pure and DOM free so it can be tested. It only decides what the player is doing: every
// rule (what a tool covers, what a run does) lives in src/shared/sim.

import { FIRE_SOURCES, fitPlacement, footprint } from '../../shared/sim';
import type {
  Direction,
  Orientation,
  Placement,
  ToolKind,
} from '../../shared/sim';

/** Practice loadout of the hidden dev mode: every tool once. */
export const DEV_LOADOUT: readonly ToolKind[] = [
  'spark',
  'meteor',
  'rain',
  'bulldozer',
  'wind',
];

export interface Target {
  readonly row: number;
  readonly col: number;
}

export interface PlanState {
  /** The loadout of the day. Dev mode swaps it for DEV_LOADOUT. */
  readonly baseLoadout: readonly ToolKind[];
  readonly dev: boolean;
  readonly placements: readonly Placement[];
  /** The picked tool, or null when the player is just looking around. */
  readonly tool: ToolKind | null;
  /** Last tapped cell for a cell tool. The preview is derived from it. */
  readonly target: Target | null;
  /** Previewed wind direction. */
  readonly windDir: Direction | null;
  readonly orientation: Orientation;
}

export function createPlanState(baseLoadout: readonly ToolKind[]): PlanState {
  return {
    baseLoadout,
    dev: false,
    placements: [],
    tool: null,
    target: null,
    windDir: null,
    orientation: 'h',
  };
}

export type PlanAction =
  | { type: 'selectTool'; tool: ToolKind }
  | { type: 'tapCell'; row: number; col: number }
  | { type: 'pickWind'; dir: Direction }
  | { type: 'toggleOrientation' }
  | { type: 'cancel' }
  | { type: 'undo' }
  | { type: 'clear' }
  | { type: 'toggleDev' };

export function loadoutOf(s: PlanState): readonly ToolKind[] {
  return s.dev ? DEV_LOADOUT : s.baseLoadout;
}

function usedCount(s: PlanState, tool: ToolKind): number {
  return s.placements.filter((p) => p.tool === tool).length;
}

/** One slot per loadout entry, in order. A slot is placed once its tool was confirmed. */
export function slotsOf(s: PlanState): { tool: ToolKind; placed: boolean }[] {
  const seen = new Map<ToolKind, number>();
  return loadoutOf(s).map((tool) => {
    const k = seen.get(tool) ?? 0;
    seen.set(tool, k + 1);
    return { tool, placed: k < usedCount(s, tool) };
  });
}

/** The placement being previewed, or null. Wind previews as soon as a direction is picked. */
export function previewOf(s: PlanState): Placement | null {
  if (s.tool === null) return null;
  if (s.tool === 'wind') {
    return s.windDir === null ? null : { tool: 'wind', dir: s.windDir };
  }
  if (s.target === null) return null;
  return fitPlacement(s.tool, s.target.row, s.target.col, s.orientation);
}

/** Go needs at least one fire source placed. Fewer than 3 tools is fine (practice). */
export function canGo(s: PlanState): boolean {
  return s.placements.some((p) => FIRE_SOURCES.includes(p.tool));
}

/**
 * The ONLY way to get something that may be sent to the server. Dev mode runs are practice:
 * they use a loadout the day does not have, so they can never be submitted.
 */
export function buildSubmission(s: PlanState): Placement[] | null {
  return s.dev ? null : [...s.placements];
}

function cancelled(s: PlanState): PlanState {
  return { ...s, tool: null, target: null, windDir: null };
}

function confirmed(s: PlanState, placement: Placement): PlanState {
  return { ...cancelled(s), placements: [...s.placements, placement] };
}

export function planReducer(s: PlanState, action: PlanAction): PlanState {
  switch (action.type) {
    case 'selectTool': {
      if (s.tool === action.tool) return cancelled(s);
      const free = slotsOf(s).some(
        (slot) => slot.tool === action.tool && !slot.placed
      );
      if (!free) return s;
      return { ...s, tool: action.tool, target: null, windDir: null };
    }
    case 'tapCell': {
      if (s.tool === null || s.tool === 'wind') return s;
      const current = previewOf(s);
      const index = action.row * 12 + action.col;
      // Tapping any cell of the preview confirms it. Anywhere else moves the preview.
      if (current !== null && footprint(current).cells.includes(index)) {
        return confirmed(s, current);
      }
      return { ...s, target: { row: action.row, col: action.col } };
    }
    case 'pickWind': {
      if (s.tool !== 'wind') return s;
      // Tap an arrow to preview it, tap the same arrow again to confirm.
      if (s.windDir === action.dir) {
        return confirmed(s, { tool: 'wind', dir: action.dir });
      }
      return { ...s, windDir: action.dir };
    }
    case 'toggleOrientation':
      return { ...s, orientation: s.orientation === 'h' ? 'v' : 'h' };
    case 'cancel':
      return cancelled(s);
    case 'undo':
      // Cancel the picked tool or preview first, then remove the last placement.
      if (s.tool !== null) return cancelled(s);
      return { ...s, placements: s.placements.slice(0, -1) };
    case 'clear':
      return { ...cancelled(s), placements: [] };
    case 'toggleDev':
      return { ...createPlanState(s.baseLoadout), dev: !s.dev };
  }
}

/** Five quick taps on the title bar toggle dev mode. */
export const TAPS_TO_TOGGLE_DEV = 5;
export const TAP_GAP_MS = 800;

export interface TapCounter {
  readonly count: number;
  readonly last: number;
}

export function registerTap(
  prev: TapCounter,
  now: number
): { counter: TapCounter; triggered: boolean } {
  const count = now - prev.last <= TAP_GAP_MS ? prev.count + 1 : 1;
  if (count >= TAPS_TO_TOGGLE_DEV) {
    return { counter: { count: 0, last: now }, triggered: true };
  }
  return { counter: { count, last: now }, triggered: false };
}
