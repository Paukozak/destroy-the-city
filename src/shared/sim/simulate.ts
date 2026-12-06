// The simulation. The single source of truth for the rules: the client previews with it,
// the server re-runs it to score. Deterministic: no randomness, no time, no environment.
// Cells are always visited in row-major order.

import {
  DIRECTION_STEP,
  ELEMENT_RULES,
  TOOL_ORDER,
  isFlammable,
} from './elements';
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
function destroy(cells: MutableCell[], index: number, ev: Events): Element {
  const cell = cellAt(cells, index);
  const was = cell.element;
  cell.element = 'ruins';
  cell.status = 'destroyed';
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
    for (const n of squareAround(index, 1, false)) wet(cells, n, ev);
  }
  for (const { index, element } of destroyed) {
    const effect = ELEMENT_RULES[element].effect;
    if (effect !== 'ring' && effect !== 'area') continue;
    ev.blasts.push({ cell: index, kind: effect });
    for (const n of squareAround(index, effect === 'ring' ? 1 : 2, false)) {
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

/** Applies the tools at tick 0 in the fixed order. Returns the wind directions. */
function applyTools(
  cells: MutableCell[],
  placements: readonly Placement[],
  ev: Events
): Direction[] {
  const winds: Direction[] = [];
  for (const tool of TOOL_ORDER) {
    for (const p of placements) {
      if (p.tool !== tool) continue;
      switch (p.tool) {
        case 'rain':
          for (const n of squareAround(indexOf(p.row, p.col), 1, true))
            wet(cells, n, ev);
          break;
        case 'bulldozer':
          for (let k = 0; k < 3; k++) {
            const i =
              p.orientation === 'h'
                ? indexOf(p.row, p.col + k)
                : indexOf(p.row + k, p.col);
            const cell = cellAt(cells, i);
            // Ruins, no points, no effects. Road, pond and ground are left alone.
            if (!isFlammable(cell.element)) continue;
            cell.element = 'ruins';
            cell.status = 'intact';
            cell.burnLeft = 0;
            ev.bulldozed.push(i);
          }
          break;
        case 'wind':
          winds.push(p.dir);
          break;
        case 'meteor': {
          const hit: { index: number; element: Element }[] = [];
          for (const [dr, dc] of [
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 1],
          ] as const) {
            const i = indexOf(p.row + dr, p.col + dc);
            const cell = cellAt(cells, i);
            if (!isFlammable(cell.element) || cell.status === 'destroyed')
              continue;
            hit.push({ index: i, element: destroy(cells, i, ev) });
          }
          resolveEffects(cells, hit, ev);
          break;
        }
        case 'spark': {
          const i = indexOf(p.row, p.col);
          const cell = cellAt(cells, i);
          if (
            isFlammable(cell.element) &&
            cell.status === 'intact' &&
            !cell.wet
          )
            ignite(cells, i, ev);
          break;
        }
      }
    }
  }
  return winds;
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
  const burning = cells.map((c) => c.status === 'burning');
  const toIgnite: number[] = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    const cell = cellAt(cells, i);
    const rule = ELEMENT_RULES[cell.element];
    if (cell.status !== 'intact' || cell.wet || !rule.flammable) continue;
    const row = Math.floor(i / GRID_SIZE);
    const col = i % GRID_SIZE;
    let count = 0;
    for (const [dr, dc] of [
      [-1, 0],
      [0, 1],
      [1, 0],
      [0, -1],
    ] as const) {
      const r = row + dr;
      const c = col + dc;
      if (inBounds(r, c) && burning[indexOf(r, c)] === true) count++;
    }
    // Wind: a burning cell also counts for the cell 2 tiles away in the wind direction.
    for (const dir of winds) {
      const { dr, dc } = DIRECTION_STEP[dir];
      const r = row - 2 * dr;
      const c = col - 2 * dc;
      if (inBounds(r, c) && burning[indexOf(r, c)] === true) count++;
    }
    if (count >= rule.igniteAt) toIgnite.push(i);
  }
  for (const i of toIgnite) ignite(cells, i, ev);

  // 3. Cells whose timer ended are destroyed. Newly ignited cells have burnLeft >= 1.
  const destroyed: { index: number; element: Element }[] = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    const cell = cellAt(cells, i);
    if (cell.status === 'burning' && cell.burnLeft <= 0) {
      destroyed.push({ index: i, element: destroy(cells, i, ev) });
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
  const missionBonus = mission.passed ? MISSION_BONUS : 0;
  return {
    cellsDestroyed,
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
  const winds = applyTools(cells, placements, setup);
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
