// Planning state of the board: which tool is picked, the preview, and the placements so far.
// Pure and DOM free so it can be tested. It only decides what the player is doing: every
// rule (what a tool covers, what a run does) lives in src/shared/sim.

import { FIRE_SOURCES, fitPlacement, sparkBlockReason } from '../../shared/sim';
import type { SparkBlock } from '../../shared/sim';
import type {
  Direction,
  Element,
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
  /**
   * Dev mode only: play with the selected day's OWN tools, exactly as a player sees it. Still
   * practice: dev runs are never submitted.
   */
  readonly playerView: boolean;
  readonly placements: readonly Placement[];
  /** The picked tool, or null when the player is just looking around. */
  readonly tool: ToolKind | null;
  /**
   * The cell the pointer is aiming at (hover, or a finger that is down) for a cell tool. The
   * preview is derived from it. Null when nothing is aimed: the finger is up or off the board.
   */
  readonly target: Target | null;
  readonly orientation: Orientation;
  /**
   * A placement the player picked up to move it. It is back in `placements` if they give up
   * (cancel, undo, pick another tool), and gone for good once the tool is placed again.
   */
  readonly lifted: Placement | null;
}

export function createPlanState(baseLoadout: readonly ToolKind[]): PlanState {
  return {
    baseLoadout,
    dev: false,
    playerView: false,
    placements: [],
    tool: null,
    target: null,
    orientation: 'h',
    lifted: null,
  };
}

/**
 * One-tap placement. There is no "confirm" step:
 * - `aim`: the pointer is over a cell (hover) or a finger is down on it or dragging. Shows the
 *   preview. `aimOff` hides it (the pointer left the board, or the finger was lifted outside).
 * - `place`: the pointer was released over a cell. The tool is placed there, at once.
 * - `pickWind`: a tap on a wind arrow places the wind at once.
 */
export type PlanAction =
  | { type: 'selectTool'; tool: ToolKind }
  | { type: 'aim'; row: number; col: number }
  | { type: 'aimOff' }
  | { type: 'place'; row: number; col: number }
  | { type: 'pickWind'; dir: Direction }
  | { type: 'toggleOrientation' }
  | { type: 'cancel' }
  | { type: 'undo' }
  | { type: 'clear' }
  | { type: 'liftAt'; row: number; col: number }
  | { type: 'toggleDev' }
  | { type: 'togglePlayerView' }
  | { type: 'setLoadout'; loadout: readonly ToolKind[] };

export function loadoutOf(s: PlanState): readonly ToolKind[] {
  return s.dev && !s.playerView ? DEV_LOADOUT : s.baseLoadout;
}

function usedCount(s: PlanState, tool: ToolKind): number {
  return s.placements.filter((p) => p.tool === tool).length;
}

/** One slot per loadout entry, in order. A slot is placed once its tool was placed. */
export function slotsOf(s: PlanState): { tool: ToolKind; placed: boolean }[] {
  const seen = new Map<ToolKind, number>();
  return loadoutOf(s).map((tool) => {
    const k = seen.get(tool) ?? 0;
    seen.set(tool, k + 1);
    return { tool, placed: k < usedCount(s, tool) };
  });
}

/** The placement being aimed at, or null. Wind has no aim: it is placed by its arrows. */
export function previewOf(s: PlanState): Placement | null {
  if (s.tool === null || s.tool === 'wind' || s.target === null) return null;
  return fitPlacement(s.tool, s.target.row, s.target.col, s.orientation);
}

/**
 * SPARK GUARD (the rule itself lives in src/shared/sim, canLightCell): true when the aimed
 * placement is a Spark on a cell with nothing to light, given the other tools placed so far.
 * The board shows that preview in red and the tool is not placed.
 */
export function sparkBlocked(
  s: PlanState,
  start: readonly Element[],
  aimed: Placement | null
): boolean {
  return sparkBlockedReason(s, start, aimed) !== null;
}

/** Same check as sparkBlocked, but says WHY (null when the Spark is fine or is not a Spark). */
export function sparkBlockedReason(
  s: PlanState,
  start: readonly Element[],
  aimed: Placement | null
): SparkBlock | null {
  if (aimed === null || aimed.tool !== 'spark') return null;
  return sparkBlockReason(start, s.placements, aimed.row, aimed.col);
}

/** What the coach says for bare ground, road, water or ruins. */
export const SPARK_BLOCKED_TEXT =
  'NOTHING TO LIGHT HERE. PICK A TREE, HOUSE OR OTHER BUILDING.';

/** What the coach says for each reason a Spark is refused. */
export const SPARK_BLOCK_TEXT: Readonly<Record<SparkBlock, string>> = {
  shockwave: 'THE METEOR ALREADY LIGHTS THIS ONE. TRY ANOTHER SPOT.',
  destroyed: 'THIS ONE IS ALREADY DESTROYED.',
  wet: "THIS ONE IS WET. IT WON'T CATCH FIRE.",
  ground: SPARK_BLOCKED_TEXT,
};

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

/** Drops the picked tool. A placement that was picked up to be moved goes back where it was. */
function cancelled(s: PlanState): PlanState {
  return {
    ...s,
    placements: s.lifted === null ? s.placements : [...s.placements, s.lifted],
    lifted: null,
    tool: null,
    target: null,
  };
}

function placed(s: PlanState, placement: Placement): PlanState {
  return {
    ...s,
    placements: [...s.placements, placement],
    lifted: null,
    tool: null,
    target: null,
  };
}

export function planReducer(s: PlanState, action: PlanAction): PlanState {
  switch (action.type) {
    case 'selectTool': {
      if (s.tool === action.tool) return cancelled(s);
      // Another tool was picked up or picked: let go of it first.
      const base = s.tool === null ? s : cancelled(s);
      const free = slotsOf(base).some(
        (slot) => slot.tool === action.tool && !slot.placed
      );
      if (free) return { ...base, tool: action.tool, target: null };
      // Already placed: pick it up again, so it can be moved.
      const at = base.placements.findLastIndex((p) => p.tool === action.tool);
      const old = base.placements[at];
      if (old === undefined) return base;
      return {
        ...base,
        placements: base.placements.filter((_, i) => i !== at),
        lifted: old,
        tool: action.tool,
        target: null,
        orientation:
          old.tool === 'bulldozer' ? old.orientation : base.orientation,
      };
    }
    case 'liftAt': {
      // A tap on a cell that holds a placed tool picks that tool up, to move it. Giving up
      // (cancel, another tool, letting go outside the board) puts it back where it was.
      if (s.tool !== null) return s;
      const at = s.placements.findIndex(
        (p) => p.tool !== 'wind' && p.row === action.row && p.col === action.col
      );
      const old = s.placements[at];
      if (old === undefined || old.tool === 'wind') return s;
      return {
        ...s,
        placements: s.placements.filter((_, i) => i !== at),
        lifted: old,
        tool: old.tool,
        target: null,
        orientation: old.tool === 'bulldozer' ? old.orientation : s.orientation,
      };
    }
    case 'aim':
      if (s.tool === null || s.tool === 'wind') return s;
      return { ...s, target: { row: action.row, col: action.col } };
    case 'aimOff':
      return s.target === null ? s : { ...s, target: null };
    case 'place': {
      if (s.tool === null || s.tool === 'wind') return s;
      return placed(
        s,
        fitPlacement(s.tool, action.row, action.col, s.orientation)
      );
    }
    case 'pickWind':
      if (s.tool !== 'wind') return s;
      return placed(s, { tool: 'wind', dir: action.dir });
    case 'toggleOrientation':
      return { ...s, orientation: s.orientation === 'h' ? 'v' : 'h' };
    case 'cancel':
      return cancelled(s);
    case 'undo':
      // Let go of the picked tool first, then remove the last placement.
      if (s.tool !== null) return cancelled(s);
      return { ...s, placements: s.placements.slice(0, -1) };
    case 'clear':
      return { ...s, placements: [], lifted: null, tool: null, target: null };
    case 'toggleDev':
      return { ...createPlanState(s.baseLoadout), dev: !s.dev };
    case 'togglePlayerView':
      // Only in dev mode. The tools change, so the board starts clean.
      return s.dev
        ? {
            ...createPlanState(s.baseLoadout),
            dev: true,
            playerView: !s.playerView,
          }
        : s;
    case 'setLoadout':
      // The practice day changed: its own tools become the base loadout. Board starts clean.
      return {
        ...createPlanState(action.loadout),
        dev: s.dev,
        playerView: s.playerView,
      };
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
