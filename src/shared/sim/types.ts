// Types for the Destroy the City simulation. Pure data, no logic.
// See docs/GAME_DESIGN.md for the rules these types describe.

export const GRID_SIZE = 12;
export const CELL_COUNT = GRID_SIZE * GRID_SIZE;
/** Safety cap: the simulation never runs more than this many ticks. */
export const MAX_TICKS = 200;
/** Tools per day (FIXED). */
export const LOADOUT_SIZE = 3;
/** Bonus added to the score when the mission passes. */
export const MISSION_BONUS = 50;

/** The 10 game elements, plus `empty` for bare ground. */
export type Element =
  | 'empty'
  | 'tree'
  | 'house'
  | 'tower'
  | 'hospital'
  | 'tank'
  | 'depot'
  | 'watertower'
  | 'road'
  | 'pond'
  | 'ruins';

/** Elements that can burn and be destroyed. Missions can only target these. */
export type FlammableElement =
  'tree' | 'house' | 'tower' | 'hospital' | 'tank' | 'depot' | 'watertower';

export type Status = 'intact' | 'burning' | 'destroyed';

/**
 * How a destroyed cell was destroyed. `burn`: it caught fire and burned down (whoever lit it: a
 * Spark, a burning neighbor, an explosion or the Meteor's shockwave). `meteor`: the Meteor's 3x3
 * impact smashed it directly. `dozer`: the Bulldozer flattened it (controlled demolition).
 */
export type DestroyCause = 'burn' | 'meteor' | 'dozer';

/**
 * How a destroy-type mission counts a cell. `any` (the default): any destroyed cell counts, by
 * fire, explosion, Meteor or Dozer. `burn`: only cells that BURNED DOWN count; cells flattened by
 * the Dozer and cells smashed directly by the Meteor's impact do not.
 */
export type MissionMethod = 'any' | 'burn';

export interface Cell {
  /** Current element. A destroyed or bulldozed cell holds `ruins`. */
  readonly element: Element;
  readonly status: Status;
  /** Wet cells cannot be ignited. Wetness never goes away and never extinguishes. */
  readonly wet: boolean;
  /** Ticks of burning left. 0 unless status is `burning`. */
  readonly burnLeft: number;
  /** Set once the cell is destroyed: how it happened. Missing on every other cell. */
  readonly destroyedBy?: DestroyCause;
}

export type Direction = 'N' | 'E' | 'S' | 'W';
export type ToolKind = 'spark' | 'meteor' | 'rain' | 'bulldozer' | 'wind';
export type Orientation = 'h' | 'v';

/**
 * A tool placement. Coordinates are (row, col), 0-based, row 0 at the top.
 * - spark: ignites the cell (row, col).
 * - meteor: destroys the 3x3 area centered on (row, col), clipped at the board edges, then
 *   a shockwave ignites the ring of cells at distance 2.
 * - rain: wets the 3x3 area centered on (row, col), clipped at the board edges.
 * - bulldozer: 3 cells starting at (row, col), going right (`h`) or down (`v`).
 * - wind: no cell, only a direction.
 */
export type Placement =
  | { readonly tool: 'spark'; readonly row: number; readonly col: number }
  | { readonly tool: 'meteor'; readonly row: number; readonly col: number }
  | { readonly tool: 'rain'; readonly row: number; readonly col: number }
  | {
      readonly tool: 'bulldozer';
      readonly row: number;
      readonly col: number;
      readonly orientation: Orientation;
    }
  | { readonly tool: 'wind'; readonly dir: Direction };

export type Mission =
  /** Destroy at least `count` cells of `element`. */
  | {
      readonly type: 'destroyCount';
      /** How cells count (default `any`). See MissionMethod. */
      readonly method?: MissionMethod;
      readonly element: FlammableElement;
      readonly count: number;
    }
  /** Destroy every cell of `element` that the starting map has. */
  | {
      readonly type: 'destroyAll';
      /** How cells count (default `any`). See MissionMethod. */
      readonly method?: MissionMethod;
      readonly element: FlammableElement;
    }
  /** Destroy every `destroy` cell while every `survive` cell keeps its original element. */
  | {
      readonly type: 'destroyAndSurvive';
      /** How cells count (default `any`). See MissionMethod. */
      readonly method?: MissionMethod;
      readonly destroy: FlammableElement;
      readonly survive: FlammableElement;
    }
  /** Destroy at least `percent` percent of the starting buildings (integer 1..100). */
  | {
      readonly type: 'destroyPercent';
      /** How cells count (default `any`). See MissionMethod. */
      readonly method?: MissionMethod;
      readonly percent: number;
    }
  /**
   * Destroy at least `count` cells of `element` while every `survive` cell keeps its original
   * element.
   */
  | {
      readonly type: 'destroyCountAndSurvive';
      /** How cells count (default `any`). See MissionMethod. */
      readonly method?: MissionMethod;
      readonly element: FlammableElement;
      readonly count: number;
      readonly survive: FlammableElement;
    }
  /**
   * Destroy at least `percent` percent (integer 1..100) of the starting buildings that are not
   * of the `survive` element, while every `survive` cell keeps its original element.
   */
  | {
      readonly type: 'destroyPercentAndSurvive';
      /** How cells count (default `any`). See MissionMethod. */
      readonly method?: MissionMethod;
      readonly percent: number;
      readonly survive: FlammableElement;
    };

/**
 * One daily puzzle. `map` is 12 strings of 12 characters, see MAP_CHARS in elements.ts.
 * It is plain JSON on purpose: the catalog in data/days/ is validated offline.
 */
export interface Day {
  readonly id: string;
  readonly map: readonly string[];
  readonly loadout: readonly ToolKind[];
  readonly mission: Mission;
}

export interface Blast {
  /** Cell index of the exploding cell. */
  readonly cell: number;
  /** `ring` = the 8 neighbors (Tank), `area` = the 5x5 area (Depot), `shock` = Meteor impact. */
  readonly kind: 'ring' | 'area' | 'shock';
}

/** What changed while this frame was produced. Cell indexes are row * 12 + col. */
export interface FrameEvents {
  readonly ignited: readonly number[];
  readonly destroyed: readonly number[];
  readonly bulldozed: readonly number[];
  /** Cells that became wet (rain or water tower flood). */
  readonly wetted: readonly number[];
  readonly blasts: readonly Blast[];
}

export interface Frame {
  /** 0 is the state after tools were applied. Then 1, 2, 3... */
  readonly tick: number;
  readonly cells: readonly Cell[];
  readonly events: FrameEvents;
}

export interface MissionProgress {
  readonly type: Mission['type'];
  readonly current: number;
  readonly target: number;
  readonly passed: boolean;
  /**
   * Only for the missions with a `survive` element: how many cells that must survive no longer hold their
   * original element (burned down, smashed or bulldozed). 0 means all are safe so far.
   */
  readonly survivorsLost?: number;
}

export interface SimStats {
  /** Number of cells destroyed during the run, by any method (Dozer demolition included). */
  readonly cellsDestroyed: number;
  /** Of those, how many the Bulldozer flattened (controlled demolition: no effects). */
  readonly demolished: number;
  /** Destroyed cells by their original element. */
  readonly destroyedByElement: Readonly<
    Partial<Record<FlammableElement, number>>
  >;
  readonly buildingsDestroyed: number;
  /** Buildings in the starting map (the denominator of percentage missions). */
  readonly buildingsTotal: number;
  /** Sum of the Value of every destroyed cell. */
  readonly baseScore: number;
  readonly missionBonus: number;
  /** baseScore + missionBonus. */
  readonly score: number;
  readonly mission: MissionProgress;
  /** Ticks simulated after setup. */
  readonly ticks: number;
  /** True if the 200-tick safety cap stopped the run while something still burned. */
  readonly capped: boolean;
}

export type SimResult =
  | {
      readonly ok: true;
      readonly frames: readonly Frame[];
      readonly stats: SimStats;
    }
  | { readonly ok: false; readonly errors: readonly string[] };
