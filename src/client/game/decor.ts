// The pixel art of the city's decoration: FLAT floors for the empty cells (paving, parking,
// lawn) and the chimney of a house. Client only, pure data.
//
// THE RULE: anything STANDING on the board is a gameplay element (it burns, explodes or has a
// rule); anything FLAT on the ground is decoration. So there are no benches, stalls, flags, fences,
// parked cars, fountains or rooftop gadgets here: a player could not tell if they burn.
//
// Everything is 16x16, flat fills, no gradients, drawn with the board's letters (see LETTERS
// in sprites.ts). The floor is always cooler, duller and lower in contrast than the game elements:
// dark navy, dark teal and purple, never orange. Floors are full tiles; the chimney is a
// transparent overlay.

import { SPRITE_SIZE } from './thumbnail-sprites';

const SIZE = SPRITE_SIZE;

type Grid = string[][];

const blank = (): Grid =>
  Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => '.'));

/** Draws `art` (any size, `.` is transparent) with its top left corner at x, y. */
function blit(grid: Grid, x: number, y: number, art: readonly string[]): Grid {
  art.forEach((line, dy) => {
    [...line].forEach((ch, dx) => {
      const row = grid[y + dy];
      if (ch !== '.' && row && x + dx >= 0 && x + dx < SIZE) row[x + dx] = ch;
    });
  });
  return grid;
}

const rows = (grid: Grid): string[] => grid.map((r) => r.join(''));

/** A transparent 16x16 sprite made of pieces of art. */
function overlay(
  ...pieces: readonly (readonly [number, number, readonly string[]])[]
): string[] {
  const grid = blank();
  for (const [x, y, art] of pieces) blit(grid, x, y, art);
  return rows(grid);
}

/** A full tile: every pixel is `fill`, then the pieces are drawn on top. */
function tile(
  fill: string,
  ...pieces: readonly (readonly [number, number, readonly string[]])[]
): string[] {
  const grid: Grid = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => fill)
  );
  for (const [x, y, art] of pieces) blit(grid, x, y, art);
  return rows(grid);
}

const hline = (len: number, ch: string) => [ch.repeat(len)];
const vline = (len: number, ch: string) =>
  Array.from({ length: len }, () => ch);

// ---- Lot floors ------------------------------------------------------------------------
//
// Each kind of lot has a base tile and a few variants with a crack, a stain or a patch. The
// variants are picked by a hash of the cell (see lots.ts), mostly the base, so a lot reads as
// one surface with a few marks and not as a repeating stamp.

// Paving slabs: a shade lighter than the ground, with darker joints along the top and left edge
// (so the joints run on across cells).
const slabs = [
  [0, 0, hline(16, 'D')] as const,
  [0, 1, vline(15, 'D')] as const,
];
const PLAZA_A = tile('S', ...slabs, [7, 7, ['DD', 'DD']]);
const PLAZA_B = tile(
  'S',
  ...slabs,
  [4, 4, ['D']],
  [11, 4, ['D']],
  [4, 11, ['D']],
  [11, 11, ['D']]
);
// A crack: a short zigzag of joint-colored pixels.
const PLAZA_C = tile(
  'S',
  ...slabs,
  [4, 4, ['D']],
  [5, 5, ['D']],
  [5, 6, ['D']],
  [6, 7, ['D']],
  [7, 7, ['D']],
  [8, 8, ['D']],
  [8, 9, ['D']],
  [9, 10, ['D']]
);
// A stain: a flat dark patch.
const PLAZA_D = tile('S', ...slabs, [9, 8, ['.HHH', 'HHHHH', '.HHH']]);

// Parking: asphalt, a back line and a divider between two stalls. A cell has two stalls.
const stalls = [
  [0, 1, hline(16, 'L')] as const,
  [0, 2, vline(13, 'L')] as const,
  [8, 2, vline(13, 'L')] as const,
];
const LOT_A = tile('A', ...stalls);
const LOT_B = tile('A', ...stalls, [3, 8, ['D', 'D']], [12, 10, ['DD']]);
// An oil stain on one stall, and a crack in the asphalt.
const LOT_C = tile('A', ...stalls, [2, 7, ['.HH.', 'HHHH', '.HH.']]);
const LOT_D = tile(
  'A',
  ...stalls,
  [11, 5, ['D']],
  [11, 6, ['D']],
  [12, 7, ['D']],
  [12, 8, ['D']],
  [13, 9, ['D']]
);

// Lawn: dark grass with tufts, three layouts, plus two with a flat patch of darker or lighter
// grass, so a park does not look stamped.
const LAWN_A = tile(
  'N',
  [2, 3, ['MM']],
  [10, 2, ['M', 'M']],
  [5, 9, ['M', 'M']],
  [12, 12, ['MM']],
  [1, 13, ['M']]
);
const LAWN_B = tile(
  'N',
  [11, 4, ['MM']],
  [3, 6, ['M', 'M']],
  [8, 11, ['MM']],
  [13, 9, ['M']],
  [6, 1, ['M']]
);
const LAWN_C = tile(
  'N',
  [4, 12, ['M', 'M']],
  [9, 6, ['MM']],
  [1, 8, ['M']],
  [13, 2, ['MM']],
  [7, 14, ['M']]
);
const LAWN_D = tile(
  'N',
  [3, 3, ['.MMMM.', 'MMMMMM', '.MMMM.']],
  [11, 11, ['M']]
);
const LAWN_E = tile('N', [8, 8, ['HHHH', 'HHHHH', '.HHHH']], [2, 2, ['MM']]);

export const LOT_TILES: Readonly<Record<string, string[]>> = {
  plazaA: PLAZA_A,
  plazaB: PLAZA_B,
  plazaC: PLAZA_C,
  plazaD: PLAZA_D,
  lotA: LOT_A,
  lotB: LOT_B,
  lotC: LOT_C,
  lotD: LOT_D,
  lawnA: LAWN_A,
  lawnB: LAWN_B,
  lawnC: LAWN_C,
  lawnD: LAWN_D,
  lawnE: LAWN_E,
};

// ---- House chimney ---------------------------------------------------------------------

export const ROOF_SPRITES: Readonly<Record<string, string[]>> = {
  // A chimney on the left slope of a house roof.
  roofChimney: overlay([4, 3, ['vv', 'rr', 'rr', 'rr']]),
  // Chimney smoke: a few gray pixels. CSS floats them up and fades them out.
  puffHouse: overlay([3, 1, ['.mm.', 'mm..']]),
};

export const DECOR_SPRITES: Readonly<Record<string, string[]>> = {
  ...LOT_TILES,
  ...ROOF_SPRITES,
};
