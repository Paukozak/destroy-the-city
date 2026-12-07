// The pixel art of the city's decoration: lot floors (plaza, parking, lawn), small
// props that stand on empty cells, and the little details on rooftops. Client only, pure data.
//
// Everything is 16x16, flat fills, no gradients, drawn with the board's letters (see LETTERS
// in sprites.ts). Decoration is always cooler and duller than the game elements: it uses the
// grays, dark teals and purples, one or two pixels of bright accent at most, and never orange.
// Props and details are transparent overlays; lot floors are full tiles.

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

// Paved plaza: slabs a shade lighter than the ground, with a few darker joints.
const PLAZA_A = tile(
  'S',
  [0, 0, hline(16, 'D')],
  [0, 1, vline(15, 'D')],
  [7, 7, ['DD', 'DD']]
);
const PLAZA_B = tile(
  'S',
  [0, 0, hline(16, 'D')],
  [0, 1, vline(15, 'D')],
  [4, 4, ['D']],
  [11, 4, ['D']],
  [4, 11, ['D']],
  [11, 11, ['D']]
);

// Parking: asphalt, a back line and a divider between two stalls. A cell has two stalls.
const stalls = [
  [0, 1, hline(16, 'L')] as const,
  [0, 2, vline(13, 'L')] as const,
  [8, 2, vline(13, 'L')] as const,
];
const LOT_A = tile('A', ...stalls);
const LOT_B = tile('A', ...stalls, [3, 8, ['D', 'D']], [12, 10, ['DD']]);

// Lawn: dark grass with tufts, three layouts so a park does not look stamped.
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

export const LOT_TILES: Readonly<Record<string, string[]>> = {
  plazaA: PLAZA_A,
  plazaB: PLAZA_B,
  lotA: LOT_A,
  lotB: LOT_B,
  lawnA: LAWN_A,
  lawnB: LAWN_B,
  lawnC: LAWN_C,
};

// ---- Props -----------------------------------------------------------------------------

const BENCH_ART = ['rrrrrrrrrr', 'v........v', 'mmmmmmmmmm', 'v........v'];
const BENCH = overlay([3, 9, BENCH_ART]);

const PLANTER = overlay([
  4,
  8,
  ['.cccccc.', 'cclcclcc', 'cccccccc', 'rrrrrrrr', 'rvvvvvvr', 'rrrrrrrr'],
]);

// A bus shelter (roof, glass back, bench) and a sign on a pole with a lilac plate.
const BUS_STOP = overlay(
  [
    1,
    5,
    [
      'mmmmmmmmmmm',
      'rrrrrrrrrrr',
      'mlllllllllm',
      'mlnllllllnm',
      'mlllllllllm',
      'm.........m',
      'mrrrrrrrrrm',
      'm.........m',
    ],
  ],
  [
    13,
    2,
    ['ppp', 'pgp', 'ppp', '.m.', '.m.', '.m.', '.m.', '.m.', '.m.', '.m.'],
  ]
);

const DUMPSTER = overlay([
  3,
  8,
  [
    'rrrrrrrrrr',
    'rrrrrrrrrr',
    'cccccccccc',
    'cccllllccc',
    'cccccccccc',
    '.v......v.',
  ],
]);

// A bicycle seen from the side, leaning on a short rail.
const BIKES = overlay(
  [
    1,
    5,
    [
      '....gg..pp..',
      '....p..pp...',
      '.mmm.pppmmm.',
      'm...mp.m...m',
      'm...m.pm...m',
      'm...m..m...m',
      '.mmm....mmm.',
    ],
  ],
  [0, 13, hline(14, 'r')]
);

const STALL = overlay([
  2,
  5,
  [
    'lljjlljjlljj',
    'lljjlljjlljj',
    '.d........d.',
    '.d.a.m.a..d.',
    '.dmmmmmmmmd.',
    '.dddddddddd.',
    '.d........d.',
    '.d........d.',
  ],
]);

const fountain = (second: boolean) =>
  overlay([
    2,
    4,
    [
      second ? '.....t.t....' : '.....tt.....',
      second ? '.....t.t....' : '.....tt.....',
      '....rrrr....',
      '..rrssssrr..',
      second ? '.rsstssttsr.' : '.rssttssssr.',
      '.rssssssssr.',
      '..rrrrrrrr..',
    ],
  ]);

const FLAG_ART = [
  ['iiiii', 'iiiii', 'iiiii'],
  ['.iiii', 'iiiii', 'iiii.'],
  ['iiii.', 'iiiii', '.iiii'],
] as const;
const flag = (frame: 0 | 1 | 2) =>
  overlay([5, 2, vline(12, 'm')], [4, 13, ['vvv']], [6, 2, FLAG_ART[frame]]);

// A traffic light with its pole at the south east corner. Three frames: stop (lilac, top),
// go (teal, bottom), caution (yellow, middle). CSS flips it to the other corners.
const light = (lit: 0 | 1 | 2) =>
  overlay(
    [
      11,
      3,
      [
        'rrr',
        `r${lit === 0 ? 'p' : 'v'}r`,
        'rrr',
        `r${lit === 2 ? 'o' : 'v'}r`,
        'rrr',
        `r${lit === 1 ? 'n' : 'v'}r`,
        'rrr',
        '.r.',
        '.r.',
        '.r.',
        '.r.',
      ],
    ],
    [11, 14, ['vvv']]
  );

// A parked car, seen from above: 6x10. `b` is the body color.
const car = (b: string): string[] => [
  '.vvvv.',
  `${b}${b}${b}${b}${b}${b}`,
  `${b}vvvv${b}`,
  `${b}vvvv${b}`,
  `${b}${b}${b}${b}${b}${b}`,
  `${b}${b}${b}${b}${b}${b}`,
  `${b}vvvv${b}`,
  `${b}vvvv${b}`,
  `${b}${b}${b}${b}${b}${b}`,
  '.rrrr.',
];
const PARKED_0 = overlay([1, 3, car('l')]);
const PARKED_1 = overlay([9, 3, car('j')]);
const PARKED_2 = overlay([1, 3, car('j')], [9, 3, car('l')]);
const PARKED_3 = overlay([1, 3, car('l')], [9, 3, car('l')]);

export const PROP_SPRITES: Readonly<Record<string, string[]>> = {
  propBench: BENCH,
  propPlanter: PLANTER,
  propBusStop: BUS_STOP,
  propDumpster: DUMPSTER,
  propBikes: BIKES,
  propStall: STALL,
  propFountain0: fountain(false),
  propFountain1: fountain(true),
  propFlag0: flag(0),
  propFlag1: flag(1),
  propFlag2: flag(2),
  propLight0: light(0),
  propLight1: light(1),
  propLight2: light(2),
  propParked0: PARKED_0,
  propParked1: PARKED_1,
  propParked2: PARKED_2,
  propParked3: PARKED_3,
};

/** What each prop is called when the player taps it. */
export const PROP_NAMES: Readonly<Record<string, string>> = {
  propBench: 'BENCH',
  propPlanter: 'PLANTER',
  propBusStop: 'BUS STOP',
  propDumpster: 'DUMPSTER',
  propBikes: 'BIKE RACK',
  propStall: 'MARKET STALL',
  propFountain: 'FOUNTAIN',
  propFlag: 'FLAG',
  propLight: 'TRAFFIC LIGHT',
  propParked: 'PARKED CARS',
};

/** Props whose sprite is a looping animation (frames `<name>0`, `<name>1`, ...). */
export const ANIMATED_PROPS: readonly string[] = [
  'propFountain',
  'propFlag',
  'propLight',
];

// ---- Rooftops --------------------------------------------------------------------------

export const ROOF_SPRITES: Readonly<Record<string, string[]>> = {
  // A satellite dish on the right side of a house roof.
  roofDish: overlay([9, 2, ['..hh', '.hh.', 'mh..']]),
  // An air conditioner box on a house roof.
  roofBox: overlay([9, 2, ['mmmm', 'mvvm', 'mmmm']]),
  // A chimney on the left slope.
  roofChimney: overlay([4, 3, ['vv', 'rr', 'rr', 'rr']]),
  // An awning over the door.
  roofAwning: overlay([6, 11, ['lilil']]),
  // Air conditioners on a tower roof.
  roofAc: overlay([3, 1, ['mmmm', 'mvvm']], [10, 1, ['mmm', 'mvm']]),
  // Smoke and steam: a few gray pixels. CSS floats them up and fades them out.
  puffHouse: overlay([3, 1, ['.mm.', 'mm..']]),
  puffTower: overlay([4, 0, ['mm.', '.mm']]),
};

export const DECOR_SPRITES: Readonly<Record<string, string[]>> = {
  ...LOT_TILES,
  ...PROP_SPRITES,
  ...ROOF_SPRITES,
};
