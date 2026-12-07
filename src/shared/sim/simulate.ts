// The simulation. The single source of truth for the rules: the client previews with it,
// the server re-runs it to score. Deterministic: no randomness, no time, no environment.
// Cells are always visited in row-major order.

import {
  BLAST_RADIUS,
  DIRECTION_STEP,
  ELEMENT_RULES,
  TOOL_ORDER,
  isFlammable,
} from './elements';
import { footprint, shockwaveCells } from './footprint';
import {
  buildStartCells,
  cellAt,
  countBuildings,
  indexOf,
  inBounds,
  parseMap,
  squareAround,
} from './grid';
import { evaluateMission } from './mission';
import { validatePlacements } from './validate';
import { CELL_COUNT, GRID_SIZE, MAX_TICKS, MISSION_BONUS } from './types';
import type {
  Blast,
  Cell,
  Day,
  Direction,
  DestroyCause,
  Element,
  FlammableElement,
  Frame,
  Placement,
  SimResult,
  SimStats,
} from './types';

type MutableCell = { -readonly [K in keyof Cell]: Cell[K] };

interface Events {
  ignited: number[];
  destroyed: number[];
  bulldozed: number[];
  wetted: number[];
  blasts: Blast[];
}

function newEvents(): Events {
  return { ignited: [], destroyed: [], bulldozed: [], wetted: [], blasts: [] };
}

function snapshot(
  tick: number,
  cells: readonly MutableCell[],
  ev: Events
): Frame {
  return {
    tick,
    cells: cells.map((c) => ({ ...c })),
    events: {
      ignited: ev.ignited,
      destroyed: ev.destroyed,
      bulldozed: ev.bulldozed,
      wetted: ev.wetted,
      blasts: ev.blasts,
    },
  };
}

function isBurning(cells: readonly MutableCell[]): boolean {
  return cells.some((c) => c.status === 'burning');
}

function ignite(cells: MutableCell[], index: number, ev: Events): void {
  const cell = cellAt(cells, index);
  cell.status = 'burning';
  cell.burnLeft = ELEMENT_RULES[cell.element].burnTicks;
  ev.ignited.push(index);
}

function wet(cells: MutableCell[], index: number, ev: Events): void {
  const cell = cellAt(cells, index);
  if (cell.wet) return;
  cell.wet = true;
  ev.wetted.push(index);
}

/** A destroyed cell becomes Ruins. Returns the element it had, for its destroy effect. */
function destroy(
  cells: MutableCell[],
  index: number,
  ev: Events,
  cause: DestroyCause
): Element {
  const cell = cellAt(cells, index);
  const was = cell.element;
  cell.element = 'ruins';
  cell.status = 'destroyed';
  cell.destroyedBy = cause;
  cell.burnLeft = 0;
  ev.destroyed.push(index);
  return was;
}

/**
 * Resolves the destroy effects of cells destroyed in the same step.
 * Order (FIXED): all floods first, then all explosion ignitions. So a cell that a
 * water tower wets in this step is not ignited by an explosion in the same step.
 * Explosions only ignite: intact, dry, flammable cells, never a reinforced Depot.
 * Cells already burning keep burning (wetness never extinguishes).
 */
function resolveEffects(
  cells: MutableCell[],
  destroyed: readonly { index: number; element: Element }[],
  ev: Events
): void {
  for (const { index, element } of destroyed) {
    if (ELEMENT_RULES[element].effect !== 'flood') continue;
    for (const n of squareAround(index, BLAST_RADIUS.flood, false)) {
      wet(cells, n, ev);
    }
  }
  for (const { index, element } of destroyed) {
    const effect = ELEMENT_RULES[element].effect;
    if (effect !== 'ring' && effect !== 'area') continue;
    ev.blasts.push({ cell: index, kind: effect });
    for (const n of squareAround(index, BLAST_RADIUS[effect], false)) {
      const target = cellAt(cells, n);
      const rule = ELEMENT_RULES[target.element];
      if (
        target.status === 'intact' &&
        !target.wet &&
        rule.flammable &&
        !rule.blastImmune
      ) {
        ignite(cells, n, ev);
      }
    }
  }
}

/** Can a Spark light this cell? A flammable, dry cell that is still intact. */
function lightable(cell: Cell): boolean {
  return isFlammable(cell.element) && cell.status === 'intact' && !cell.wet;
}

/**
 * Why a Spark has nothing to light: `shockwave` (the Meteor's shockwave or a blast already lit
 * the cell), `destroyed` (the Meteor or the Dozer destroyed it), `wet` (a Rain wet it) or
 * `ground` (bare ground, road, water or ruins: nothing flammable). Checked in that order.
 */
export type SparkBlock = 'shockwave' | 'destroyed' | 'wet' | 'ground';

function blockReason(cell: Cell): SparkBlock | null {
  if (cell.status === 'burning') return 'shockwave';
  if (cell.status === 'destroyed') return 'destroyed';
  if (!isFlammable(cell.element)) return 'ground';
  if (cell.wet) return 'wet';
  return null;
}

/** Applies the tools at tick 0 in the fixed order. Returns the wind directions. */
function applyTools(
  cells: MutableCell[],
  placements: readonly Placement[],
  ev: Events,
  deadSparks?: number[]
): Direction[] {
  const winds: Direction[] = [];
  for (const tool of TOOL_ORDER) {
    for (const p of placements) {
      if (p.tool !== tool) continue;
      switch (p.tool) {
        // Rain, Bulldozer and Meteor (its crater) cover exactly footprint(p): the same cells the
        // client draws in its preview.
        case 'rain':
          for (const n of footprint(p).cells) wet(cells, n, ev);
          break;
        case 'bulldozer':
          for (const i of footprint(p).cells) {
            const cell = cellAt(cells, i);
            // Controlled demolition: the cell is DESTROYED (full value, counts for missions that
            // allow any method) but triggers NO effect: no explosion, no flood. Road, pond and
            // ground are left alone.
            if (!isFlammable(cell.element)) continue;
            cell.element = 'ruins';
            cell.status = 'destroyed';
            cell.destroyedBy = 'dozer';
            cell.burnLeft = 0;
            ev.bulldozed.push(i);
          }
          break;
        case 'wind':
          winds.push(p.dir);
          break;
        case 'meteor': {
          const hit: { index: number; element: Element }[] = [];
          for (const i of footprint(p).cells) {
            const cell = cellAt(cells, i);
            if (!isFlammable(cell.element) || cell.status === 'destroyed')
              continue;
            hit.push({
              index: i,
              element: destroy(cells, i, ev, 'meteor'),
            });
          }
          resolveEffects(cells, hit, ev);
          // The shockwave: like a blast ring, it ignores neighbor thresholds but never
          // ignites a wet, burning, destroyed or blast-immune (Depot) cell.
          const ring = shockwaveCells(p);
          if (ring.length > 0)
            ev.blasts.push({ cell: indexOf(p.row, p.col), kind: 'shock' });
          for (const n of ring) {
            const target = cellAt(cells, n);
            const rule = ELEMENT_RULES[target.element];
            if (
              target.status === 'intact' &&
              !target.wet &&
              rule.flammable &&
              !rule.blastImmune
            ) {
              ignite(cells, n, ev);
            }
          }
          break;
        }
        case 'spark': {
          const i = indexOf(p.row, p.col);
          const cell = cellAt(cells, i);
          if (lightable(cell)) ignite(cells, i, ev);
          else deadSparks?.push(i);
          break;
        }
      }
    }
  }
  return winds;
}

function bump(counts: Uint8Array, index: number): void {
  counts[index] = (counts[index] ?? 0) + 1;
}

/** One tick. Order: advance timers, ignite from neighbors, destroy, resolve effects. */
function tick(
  cells: MutableCell[],
  winds: readonly Direction[],
  ev: Events
): void {
  // 1. Burning cells advance their timer.
  for (const cell of cells) {
    if (cell.status === 'burning') cell.burnLeft -= 1;
  }

  // 2. Neighbor ignition. Every check reads the same snapshot of who is burning, and that
  // snapshot still includes cells whose timer just ran out (they burn until step 3).
  // Each burning cell adds one to its 4 neighbors, and one more to the cell 2 tiles away in
  // each wind direction (a burning cell counts for the cell 2 tiles away in the wind
  // direction). The counts are then read in row-major order, so the result is the same as
  // asking every cell about its neighbors, only cheaper: this loop runs millions of times in
  // the offline solver.
  const counts = new Uint8Array(CELL_COUNT);
  for (let i = 0; i < CELL_COUNT; i++) {
    if (cellAt(cells, i).status !== 'burning') continue;
    const row = Math.floor(i / GRID_SIZE);
    const col = i % GRID_SIZE;
    if (row > 0) bump(counts, i - GRID_SIZE);
    if (col < GRID_SIZE - 1) bump(counts, i + 1);
    if (row < GRID_SIZE - 1) bump(counts, i + GRID_SIZE);
    if (col > 0) bump(counts, i - 1);
    for (const dir of winds) {
      const { dr, dc } = DIRECTION_STEP[dir];
      const r = row + 2 * dr;
      const c = col + 2 * dc;
      if (inBounds(r, c)) bump(counts, indexOf(r, c));
    }
  }
  const toIgnite: number[] = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    const count = counts[i] as number;
    if (count === 0) continue;
    const cell = cellAt(cells, i);
    const rule = ELEMENT_RULES[cell.element];
    if (cell.status !== 'intact' || cell.wet || !rule.flammable) continue;
    if (count >= rule.igniteAt) toIgnite.push(i);
  }
  for (const i of toIgnite) ignite(cells, i, ev);

  // 3. Cells whose timer ended are destroyed. Newly ignited cells have burnLeft >= 1.
  const destroyed: { index: number; element: Element }[] = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    const cell = cellAt(cells, i);
    if (cell.status === 'burning' && cell.burnLeft <= 0) {
      destroyed.push({
        index: i,
        element: destroy(cells, i, ev, 'burn'),
      });
    }
  }

  // 4. Destroy effects, same tick. Cells ignited by explosions burn from the next tick on.
  resolveEffects(cells, destroyed, ev);
}

function computeStats(
  day: Day,
  start: readonly Element[],
  final: readonly Cell[],
  ticks: number,
  capped: boolean
): SimStats {
  const destroyedByElement: Partial<Record<FlammableElement, number>> = {};
  let cellsDestroyed = 0;
  let buildingsDestroyed = 0;
  let baseScore = 0;
  start.forEach((element, i) => {
    if (cellAt(final, i).status !== 'destroyed' || !isFlammable(element))
      return;
    cellsDestroyed++;
    destroyedByElement[element] = (destroyedByElement[element] ?? 0) + 1;
    baseScore += ELEMENT_RULES[element].value;
    if (ELEMENT_RULES[element].building) buildingsDestroyed++;
  });
  const mission = evaluateMission(day.mission, start, final);
  const demolished = final.filter((c) => c.destroyedBy === 'dozer').length;
  const missionBonus = mission.passed ? MISSION_BONUS : 0;
  return {
    cellsDestroyed,
    demolished,
    destroyedByElement,
    buildingsDestroyed,
    buildingsTotal: countBuildings(start),
    baseScore,
    missionBonus,
    score: baseScore + missionBonus,
    mission,
    ticks,
    capped,
  };
}

/**
 * The board right after the tools are applied at tick 0 (what frame 0 shows), and the wind
 * directions that will blow during the run. This is the exact state the chain reaction
 * starts from, so the offline solver can tell when two different placements lead to the
 * same run. Placements must already be valid (see validatePlacements): this does not check.
 */
export function setupBoard(
  start: readonly Element[],
  placements: readonly Placement[]
): { cells: Cell[]; winds: Direction[]; deadSparks: number[] } {
  const cells = buildStartCells(start) as MutableCell[];
  const deadSparks: number[] = [];
  const winds = applyTools(cells, placements, newEvents(), deadSparks);
  return { cells, winds, deadSparks };
}

/**
 * SPARK GUARD. Can a Spark placed on (row, col) light anything, given the OTHER tools in the
 * plan? It needs a flammable, dry, intact cell: bare ground, decoration, road, water, ruins and
 * wet cells (a Rain in the plan wets them first), or a cell the Dozer or Meteor already
 * destroyed, or one the Meteor's shockwave already lit, have nothing to light. simulate() rejects
 * such a Spark with this same rule, so the server refuses it too, and the client uses this to
 * show the preview in red.
 */
export function canLightCell(
  start: readonly Element[],
  others: readonly Placement[],
  row: number,
  col: number
): boolean {
  return sparkBlockReason(start, others, row, col) === null;
}

/**
 * The reason a Spark on (row, col) would have nothing to light, given the OTHER tools in the
 * plan, or null when it can light the cell. Same rule as canLightCell (outside the board counts
 * as `ground`). The client uses it to say WHY the Spark is refused.
 */
export function sparkBlockReason(
  start: readonly Element[],
  others: readonly Placement[],
  row: number,
  col: number
): SparkBlock | null {
  if (!inBounds(row, col)) return 'ground';
  const cells = buildStartCells(start) as MutableCell[];
  applyTools(
    cells,
    others.filter((p) => p.tool !== 'spark'),
    newEvents()
  );
  return blockReason(cellAt(cells, indexOf(row, col)));
}

/**
 * The same run as simulate(), with only the final stats: no frames are built, so it is much
 * cheaper. It uses the same applyTools and tick, so it cannot disagree with simulate(). For
 * the offline solver, which runs millions of boards. `start` comes from parseMap and the
 * placements must already be valid (see validatePlacements): this does not check.
 */
export function simulateStats(
  day: Day,
  start: readonly Element[],
  placements: readonly Placement[]
): SimStats {
  const cells = buildStartCells(start) as MutableCell[];
  const winds = applyTools(cells, placements, newEvents());
  let ticks = 0;
  while (isBurning(cells) && ticks < MAX_TICKS) {
    ticks++;
    tick(cells, winds, newEvents());
  }
  return computeStats(day, start, cells, ticks, isBurning(cells));
}

/**
 * Runs a day with the player's placements. Returns every frame of the chain reaction
 * (frame 0 is the board after tools, then one frame per tick) and the final stats.
 * Invalid input (broken map, placements outside the loadout or the board) returns
 * `{ ok: false, errors }` and nothing is simulated.
 */
export function simulate(
  day: Day,
  placements: readonly Placement[]
): SimResult {
  const parsed = parseMap(day.map);
  if ('errors' in parsed) return { ok: false, errors: parsed.errors };
  const errors = validatePlacements(day, placements);
  if (errors.length > 0) return { ok: false, errors };

  const start = parsed.elements;
  const cells = buildStartCells(start) as MutableCell[];

  const setup = newEvents();
  const deadSparks: number[] = [];
  const winds = applyTools(cells, placements, setup, deadSparks);
  if (deadSparks.length > 0) {
    return {
      ok: false,
      errors: deadSparks.map(
        (i) =>
          `spark at (${Math.floor(i / GRID_SIZE)}, ${i % GRID_SIZE}): nothing to light there (${blockReason(cellAt(cells, i)) ?? 'ground'})`
      ),
    };
  }
  const frames: Frame[] = [snapshot(0, cells, setup)];

  let ticks = 0;
  while (isBurning(cells) && ticks < MAX_TICKS) {
    ticks++;
    const ev = newEvents();
    tick(cells, winds, ev);
    frames.push(snapshot(ticks, cells, ev));
  }

  const stats = computeStats(day, start, cells, ticks, isBurning(cells));
  return { ok: true, frames, stats };
}
