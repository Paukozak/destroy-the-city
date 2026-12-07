// What each EMPTY cell of the board looks like: a flat city lot. Client only, pure and
// deterministic: the result depends only on which cells are empty, road or water and on a hash
// of row and column. No random numbers, no clock, and nothing here touches the simulation:
// a lot is decoration, it never changes what a cell is or how it burns.
//
// Empty cells that touch each other form one lot, and the whole lot gets one character
// (plaza, parking, park, sidewalk), so the city reads as districts and not as noise. A lot is
// ONLY a flat floor: nothing stands on it (no benches, cars, stalls...), because anything standing
// on the board must be a gameplay element.

import { GRID_SIZE } from '../../shared/sim';
import { hashCell } from './terrain';

export type LotKind = 'sidewalk' | 'plaza' | 'parking' | 'park';

export interface Lot {
  readonly kind: LotKind;
  /** Floor tile sprite name. */
  readonly tile: string;
}

/** What tapping any flat ground says. */
export const GROUND_TEXT = 'GROUND: DECORATION. IT CANNOT BURN.';

/** The sentence shown when the player taps a lot. Every lot is just ground. */
export function describeLot(): string {
  return GROUND_TEXT;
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
    for (const cell of cells) {
      const r = Math.floor(cell / size);
      const c = cell % size;
      const h = hashCell(r, c);
      out[cell] = lotCell(kind, { h, parity: (r + c) % 2 });
    }
  });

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
  readonly parity: number;
}

function lotCell(kind: LotKind, f: CellFacts): Lot {
  switch (kind) {
    case 'plaza':
      return {
        kind,
        tile:
          f.h % 5 === 0
            ? 'plazaC'
            : f.h % 7 === 0
              ? 'plazaD'
              : f.parity === 0
                ? 'plazaA'
                : 'plazaB',
      };
    case 'park':
      return {
        kind,
        tile:
          f.h % 6 === 0
            ? 'lawnD'
            : f.h % 6 === 1
              ? 'lawnE'
              : (['lawnA', 'lawnB', 'lawnC'][f.h % 3] ?? 'lawnA'),
      };
    case 'parking':
      return {
        kind,
        tile:
          f.h % 6 === 0
            ? 'lotC'
            : f.h % 6 === 1
              ? 'lotD'
              : f.h % 3 === 0
                ? 'lotB'
                : 'lotA',
      };
    case 'sidewalk':
      return { kind, tile: f.h % 7 === 0 ? 'walk1' : 'walk0' };
  }
}
