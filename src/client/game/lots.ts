// What each EMPTY cell of the board looks like: a city lot. Client only, pure and
// deterministic: the result depends only on which cells are empty, road or water and on a hash
// of row and column. No random numbers, no clock, and nothing here touches the simulation:
// a lot is decoration, it never changes what a cell is or how it burns.
//
// Empty cells that touch each other form one lot, and the whole lot gets one character
// (plaza, parking, park, sidewalk), so the city reads as districts and not as
// noise. Props (benches, parked cars, a fountain...) go on a few cells of each lot.

import { GRID_SIZE } from '../../shared/sim';
import { PROP_NAMES } from './decor';
import { hashCell } from './terrain';

export type LotKind = 'sidewalk' | 'plaza' | 'parking' | 'park';

export const LOT_NAMES: Readonly<Record<LotKind, string>> = {
  sidewalk: 'SIDEWALK',
  plaza: 'PLAZA',
  parking: 'PARKING LOT',
  park: 'PARK',
};

export interface Lot {
  readonly kind: LotKind;
  /** Floor tile sprite name. */
  readonly tile: string;
  /** A prop sprite name (animated props without the frame number), or null. */
  readonly prop: string | null;
  /** Traffic light only: the corner of the cell the pole stands in. */
  readonly corner?: 'nw' | 'ne' | 'sw' | 'se';
}

/** The sentence shown when the player taps a lot. */
export function describeLot(kind: LotKind, prop: string | null = null): string {
  const name =
    prop !== null
      ? (PROP_NAMES[prop.replace(/[0-9]$/, '')] ?? LOT_NAMES[kind])
      : LOT_NAMES[kind];
  return `${name}. It cannot burn.`;
}

/**
 * The part of the board that decides the lots, as one character per cell: `.` empty, `=` road,
 * `~` water and `x` for anything else. It does not change while a run plays (a burnt house is
 * still `x`), so it is a good memo key.
 */
export function layoutKey(
  cells: readonly { readonly element: string }[]
): string {
  return cells
    .map((c) =>
      c.element === 'empty'
        ? '.'
        : c.element === 'road'
          ? '='
          : c.element === 'pond'
            ? '~'
            : 'x'
    )
    .join('');
}

const MAX_LIGHTS = 4;

interface Group {
  readonly cells: number[];
  readonly roadAdjacent: boolean;
  readonly waterAdjacent: boolean;
}

/**
 * The lot of every cell, by index: null for a cell that is not empty.
 * `layout` is the string from layoutKey.
 */
export function planLots(
  layout: string,
  size: number = GRID_SIZE
): (Lot | null)[] {
  const at = (r: number, c: number) =>
    r < 0 || c < 0 || r >= size || c >= size ? '' : layout.charAt(r * size + c);
  const isEmpty = (r: number, c: number) => at(r, c) === '.';
  const isRoad = (r: number, c: number) => at(r, c) === '=';
  const isWater = (r: number, c: number) => at(r, c) === '~';
  const around = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;

  // Lots: groups of empty cells that touch (row-major flood fill).
  const groupOf = new Map<number, number>();
  const groups: Group[] = [];
  for (let i = 0; i < size * size; i++) {
    if (!isEmpty(Math.floor(i / size), i % size) || groupOf.has(i)) continue;
    const cells: number[] = [];
    const todo = [i];
    groupOf.set(i, groups.length);
    let roadAdjacent = false;
    let waterAdjacent = false;
    while (todo.length > 0) {
      const cur = todo.pop() as number;
      cells.push(cur);
      const r = Math.floor(cur / size);
      const c = cur % size;
      for (const [dr, dc] of around) {
        const nr = r + dr;
        const nc = c + dc;
        if (isRoad(nr, nc)) roadAdjacent = true;
        if (isWater(nr, nc)) waterAdjacent = true;
        const next = nr * size + nc;
        if (isEmpty(nr, nc) && !groupOf.has(next)) {
          groupOf.set(next, groups.length);
          todo.push(next);
        }
      }
    }
    cells.sort((a, b) => a - b);
    groups.push({ cells, roadAdjacent, waterAdjacent });
  }

  const out: (Lot | null)[] = Array.from({ length: size * size }, () => null);

  groups.forEach((group) => {
    const { cells } = group;
    const first = cells[0] ?? 0;
    const roll = hashCell(Math.floor(first / size), first % size) % 100;
    const kind = pickKind(group, roll);
    // The cells in a fixed, hash-shuffled order: the first ones get the one-off props.
    const order = [...cells].sort(
      (a, b) =>
        hashCell(Math.floor(a / size), a % size) -
          hashCell(Math.floor(b / size), b % size) || a - b
    );
    const special = new Map<number, number>();
    order.forEach((cell, n) => special.set(cell, n));

    for (const cell of cells) {
      const r = Math.floor(cell / size);
      const c = cell % size;
      const h = hashCell(r, c);
      const n = special.get(cell) ?? 0;
      out[cell] = lotCell(kind, {
        h,
        n,
        count: cells.length,
        parity: (r + c) % 2,
      });
    }
  });

  placeTrafficLights(out, size, isRoad);
  return out;
}

function pickKind(group: Group, roll: number): LotKind {
  const size = group.cells.length;
  if (size === 1) {
    if (group.roadAdjacent) return 'sidewalk';
    return roll % 3 === 0 ? 'park' : 'plaza';
  }
  if (group.waterAdjacent) return roll < 55 ? 'park' : 'plaza';
  if (group.roadAdjacent) {
    if (roll < 34) return 'parking';
    if (roll < 62) return 'park';
    if (roll < 90) return 'plaza';
    return size <= 3 ? 'sidewalk' : 'plaza';
  }
  return roll < 50 ? 'park' : 'plaza';
}

interface CellFacts {
  /** Hash of the cell. */
  readonly h: number;
  /** Rank of the cell inside its lot, by hash (0 = first pick for a one-off prop). */
  readonly n: number;
  readonly count: number;
  readonly parity: number;
}

function lotCell(kind: LotKind, f: CellFacts): Lot {
  switch (kind) {
    case 'plaza': {
      let prop: string | null = null;
      if (f.count >= 3 && f.n === 0) prop = 'propFountain';
      else if (f.count >= 2 && f.n === 1) prop = 'propFlag';
      else if (f.count >= 4 && f.n === 2) prop = 'propStall';
      else if (f.count === 1)
        prop =
          ['propPlanter', 'propBench', null, 'propBikes', null][f.h % 5] ??
          null;
      else if (f.h % 5 === 0) prop = 'propPlanter';
      else if (f.h % 9 === 0) prop = 'propBench';
      return {
        kind,
        tile: f.parity === 0 ? 'plazaA' : 'plazaB',
        prop,
      };
    }
    case 'park': {
      const tile = ['lawnA', 'lawnB', 'lawnC'][f.h % 3] ?? 'lawnA';
      let prop: string | null = null;
      if (f.n === 0 || (f.count >= 4 && f.n === 2)) prop = 'propBench';
      else if (f.h % 6 === 0) prop = 'propPlanter';
      return { kind, tile, prop };
    }
    case 'parking': {
      let prop: string | null = null;
      if (f.count >= 3 && f.n === 0) prop = 'propDumpster';
      else if (f.h % 9 < 4) prop = `propParked${f.h % 4}`;
      return {
        kind,
        tile: f.h % 3 === 0 ? 'lotB' : 'lotA',
        prop,
      };
    }
    case 'sidewalk': {
      const props = [
        'propBench',
        null,
        'propBusStop',
        null,
        'propDumpster',
        null,
        null,
        null,
      ];
      return {
        kind,
        tile: f.h % 7 === 0 ? 'walk1' : 'walk0',
        prop: props[f.h % props.length] ?? null,
      };
    }
  }
}

/**
 * Up to MAX_LIGHTS traffic lights, on empty cells diagonal to a road junction, with the pole in
 * the corner nearest the junction. At most one per junction, junctions in hash order.
 */
function placeTrafficLights(
  out: (Lot | null)[],
  size: number,
  isRoad: (r: number, c: number) => boolean
): void {
  const junctions: [number, number][] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isRoad(r, c)) continue;
      const arms =
        Number(isRoad(r - 1, c)) +
        Number(isRoad(r + 1, c)) +
        Number(isRoad(r, c - 1)) +
        Number(isRoad(r, c + 1));
      if (arms >= 3) junctions.push([r, c]);
    }
  }
  junctions.sort(
    (a, b) =>
      hashCell(a[0], a[1]) - hashCell(b[0], b[1]) || a[0] - b[0] || a[1] - b[1]
  );
  let placed = 0;
  for (const [jr, jc] of junctions) {
    if (placed >= MAX_LIGHTS) break;
    for (const [dr, dc] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      const r = jr + dr;
      const c = jc + dc;
      const lot = out[r * size + c];
      if (r < 0 || c < 0 || r >= size || c >= size || !lot) continue;
      // The junction is at (-dr, -dc) from the cell: the pole goes in that corner.
      const corner = `${dr > 0 ? 'n' : 's'}${dc > 0 ? 'w' : 'e'}` as
        'nw' | 'ne' | 'sw' | 'se';
      out[r * size + c] = { ...lot, prop: 'propLight', corner };
      placed++;
      break;
    }
  }
}
