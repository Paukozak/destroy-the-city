import { ELEMENT_RULES, elementFromChar } from './elements';
import { GRID_SIZE } from './types';
import type { Cell, Element } from './types';

/** Cell index in row-major order. */
export function indexOf(row: number, col: number): number {
  return row * GRID_SIZE + col;
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
}

/** Indexes of the cells within `radius` (Chebyshev) of `index`, clipped to the board, row-major. */
export function squareAround(
  index: number,
  radius: number,
  includeCenter: boolean
): number[] {
  const row = Math.floor(index / GRID_SIZE);
  const col = index % GRID_SIZE;
  const out: number[] = [];
  for (let r = row - radius; r <= row + radius; r++) {
    for (let c = col - radius; c <= col + radius; c++) {
      if (!inBounds(r, c)) continue;
      if (!includeCenter && r === row && c === col) continue;
      out.push(indexOf(r, c));
    }
  }
  return out;
}

/** Cell at `index`. The index always comes from our own loops, so a miss is a bug. */
export function cellAt<T>(cells: readonly T[], index: number): T {
  const cell = cells[index];
  if (cell === undefined) throw new Error(`cell index out of range: ${index}`);
  return cell;
}

/**
 * Parses Day.map into 144 elements (row-major). Returns the problems found instead
 * when the map has the wrong shape or unknown characters.
 */
export function parseMap(
  map: readonly string[]
): { elements: Element[] } | { errors: string[] } {
  const errors: string[] = [];
  if (!Array.isArray(map) || map.length !== GRID_SIZE) {
    return { errors: [`map must have ${GRID_SIZE} rows`] };
  }
  const elements: Element[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    const line: unknown = map[r];
    if (typeof line !== 'string' || line.length !== GRID_SIZE) {
      errors.push(`map row ${r} must be a string of ${GRID_SIZE} characters`);
      continue;
    }
    for (let c = 0; c < GRID_SIZE; c++) {
      const char = line.charAt(c);
      const element = elementFromChar(char);
      if (element === undefined) {
        errors.push(`map row ${r}, col ${c}: unknown character "${char}"`);
        continue;
      }
      elements.push(element);
    }
  }
  if (errors.length > 0) return { errors };
  return { elements };
}

/** Fresh starting cells: every cell intact. Pond neighbors start wet. */
export function buildStartCells(elements: readonly Element[]): Cell[] {
  const wet: boolean[] = elements.map(() => false);
  elements.forEach((element, index) => {
    if (element !== 'pond') return;
    for (const n of squareAround(index, 1, false)) wet[n] = true;
  });
  return elements.map((element, index) => ({
    element,
    status: 'intact',
    wet: wet[index] === true,
    burnLeft: 0,
  }));
}

export function countBuildings(elements: readonly Element[]): number {
  let total = 0;
  for (const e of elements) if (ELEMENT_RULES[e].building) total++;
  return total;
}

export function countElement(
  elements: readonly Element[],
  element: Element
): number {
  let total = 0;
  for (const e of elements) if (e === element) total++;
  return total;
}
