// How the floor of the city is drawn: pavement, sidewalks next to roads, grass patches,
// and road tiles that join up with their neighbours. Client only, pure and deterministic:
// the look of a cell depends only on its row/col and on which neighbours are roads, never
// on a random number or the clock. Nothing here touches the simulation.
//
// Letters: P pavement, D pavement joint/speck, G/H grass patch, W crosswalk paint,
// Road tiles use the thumbnail palette: l curb (dark teal), j asphalt (purple), o lane paint
// (yellow), q manhole (navy), and W for crosswalk paint (cream).

import { SPRITE_SIZE } from './thumbnail-sprites';

const SIZE = SPRITE_SIZE;

/** A small integer hash of a cell position. Same cell, same number, always. */
export function hashCell(row: number, col: number): number {
  let h = Math.imul(row + 1, 374761393) ^ Math.imul(col + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// ---- Ground tiles --------------------------------------------------------------------

export const GROUND_SPRITES = [
  'pave0',
  'pave1',
  'pave2',
  'grassA',
  'grassB',
  'walk0',
  'walk1',
  'walk2',
] as const;
export type GroundSprite = (typeof GROUND_SPRITES)[number];

/**
 * Which floor tile an empty cell gets. Cells that touch a road are sidewalk (paving joints,
 * now and then a planter or a manhole). The rest is plain pavement with a few specks and,
 * rarely, a patch of grass. All of it stays low contrast so elements always stand out.
 */
export function groundSprite(
  row: number,
  col: number,
  nextToRoad: boolean
): GroundSprite {
  const roll = hashCell(row, col) % 100;
  if (nextToRoad) {
    if (roll < 70) return 'walk0';
    if (roll < 85) return 'walk1';
    return 'walk2';
  }
  if (roll < 45) return 'pave0';
  if (roll < 70) return 'pave1';
  if (roll < 88) return 'pave2';
  if (roll < 94) return 'grassA';
  return 'grassB';
}

type Pixel = readonly [number, number];

/** A blank 16x16 grid, painted with the given letters at the given pixels. */
function paint(
  layers: readonly { letter: string; pixels: readonly Pixel[] }[]
): string[] {
  const rows = Array.from({ length: SIZE }, () => '.'.repeat(SIZE).split(''));
  for (const { letter, pixels } of layers) {
    for (const [x, y] of pixels) {
      const row = rows[y];
      if (row && x >= 0 && x < SIZE) row[x] = letter;
    }
  }
  return rows.map((r) => r.join(''));
}

/** A solid block, for planters and the like. */
function block(x0: number, y0: number, w: number, h: number): Pixel[] {
  const out: Pixel[] = [];
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) out.push([x, y]);
  }
  return out;
}

/**
 * Brick-bond paving joints: a horizontal joint every 8 rows and vertical joints that shift
 * by half a brick on alternate rows. The period (8 and 16) divides the tile, so the pattern
 * runs on across cells. Barely darker than the pavement.
 */
function joints(): Pixel[] {
  const out: Pixel[] = [];
  for (let x = 0; x < SIZE; x++) {
    out.push([x, 0], [x, 8]);
  }
  for (let y = 1; y < 8; y++) out.push([0, y]);
  for (let y = 9; y < SIZE; y++) out.push([8, y]);
  return out;
}

/** A small round manhole cover, 4x4. */
function manhole(x0: number, y0: number): Pixel[] {
  return [
    [x0 + 1, y0],
    [x0 + 2, y0],
    [x0, y0 + 1],
    [x0 + 1, y0 + 1],
    [x0 + 2, y0 + 1],
    [x0 + 3, y0 + 1],
    [x0, y0 + 2],
    [x0 + 1, y0 + 2],
    [x0 + 2, y0 + 2],
    [x0 + 3, y0 + 2],
    [x0 + 1, y0 + 3],
    [x0 + 2, y0 + 3],
  ];
}

export const GROUND_TILES: Readonly<Record<GroundSprite, string[]>> = {
  pave0: paint([
    {
      letter: 'D',
      pixels: [
        [2, 3],
        [3, 3],
        [10, 7],
        [11, 7],
        [5, 12],
        [6, 12],
        [13, 1],
        [1, 9],
        [12, 13],
        [8, 5],
        [14, 14],
      ],
    },
  ]),
  pave1: paint([
    {
      letter: 'D',
      pixels: [
        [1, 1],
        [2, 1],
        [9, 4],
        [10, 4],
        [10, 5],
        [4, 10],
        [5, 10],
        [12, 11],
        [13, 11],
        [13, 12],
        [7, 14],
      ],
    },
  ]),
  pave2: paint([
    {
      letter: 'D',
      pixels: [
        [7, 2],
        [8, 2],
        [2, 7],
        [2, 8],
        [11, 10],
        [12, 10],
        [12, 11],
        [4, 13],
        [5, 13],
        [13, 5],
        [0, 12],
      ],
    },
  ]),
  // Grass patches: a soft blob (`G`) with a few darker tufts (`H`). Low contrast on purpose.
  grassA: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '....GGGG........',
    '...GGGGGGG......',
    '..GGGHGGGGG.....',
    '..GGGGGGHGG.....',
    '...GGGGGGGG.....',
    '....GGGGGG......',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  grassB: [
    '................',
    '................',
    '................',
    '................',
    '.........GGG....',
    '.......GGGGGG...',
    '......GGGHGGGG..',
    '......GGGGGGGG..',
    '.......GGGGHG...',
    '........GGGG....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  // Sidewalk: paving joints only, joints plus a planter, joints plus a manhole.
  walk0: paint([{ letter: 'D', pixels: joints() }]),
  walk1: paint([
    { letter: 'D', pixels: joints() },
    { letter: 'H', pixels: block(10, 10, 5, 5) },
    { letter: 'G', pixels: block(11, 11, 3, 3) },
  ]),
  walk2: paint([
    { letter: 'D', pixels: joints() },
    { letter: 'D', pixels: manhole(9, 2) },
  ]),
};

// ---- Roads ---------------------------------------------------------------------------

export const ROAD_N = 1;
export const ROAD_E = 2;
export const ROAD_S = 4;
export const ROAD_W = 8;

/**
 * Which sides of a road cell continue as road. A road that runs into the board edge keeps
 * going past it: the off-board side counts as road when the opposite side is road, so the
 * asphalt reaches the edge with no end cap. (A road that only runs ALONG an edge does not
 * sprout a branch off the board.)
 */
export function roadMask(
  isRoad: (row: number, col: number) => boolean,
  size: number,
  row: number,
  col: number
): number {
  const inside = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < size && c < size;
  const road = (r: number, c: number) => inside(r, c) && isRoad(r, c);
  // A side is open when it is road, or when it is off the board and the opposite side is road.
  const open = (r: number, c: number, oppositeR: number, oppositeC: number) =>
    inside(r, c) ? isRoad(r, c) : road(oppositeR, oppositeC);
  let mask = 0;
  if (open(row - 1, col, row + 1, col)) mask |= ROAD_N;
  if (open(row, col + 1, row, col - 1)) mask |= ROAD_E;
  if (open(row + 1, col, row - 1, col)) mask |= ROAD_S;
  if (open(row, col - 1, row, col + 1)) mask |= ROAD_W;
  return mask;
}

export function popcount(mask: number): number {
  let n = 0;
  for (let m = mask; m > 0; m >>= 1) n += m & 1;
  return n;
}

export const isStraight = (mask: number): boolean =>
  mask === (ROAD_N | ROAD_S) || mask === (ROAD_E | ROAD_W);

/**
 * The tile for a road cell, as a sprite name: `road<mask>_<crosswalks>_<manhole>`.
 * Crosswalks (a bit per side) appear on a straight road right next to a junction, and a
 * manhole on some straight cells. Everything else is plain.
 */
export function roadTileName(
  isRoad: (row: number, col: number) => boolean,
  size: number,
  row: number,
  col: number
): string {
  const mask = roadMask(isRoad, size, row, col);
  if (!isStraight(mask)) return `road${mask}_0_0`;
  const junction = (r: number, c: number) =>
    r >= 0 &&
    c >= 0 &&
    r < size &&
    c < size &&
    isRoad(r, c) &&
    popcount(roadMask(isRoad, size, r, c)) >= 3;
  let zebra = 0;
  if (mask & ROAD_N && junction(row - 1, col)) zebra |= ROAD_N;
  if (mask & ROAD_S && junction(row + 1, col)) zebra |= ROAD_S;
  if (mask & ROAD_E && junction(row, col + 1)) zebra |= ROAD_E;
  if (mask & ROAD_W && junction(row, col - 1)) zebra |= ROAD_W;
  const manhole = zebra === 0 && hashCell(row, col) % 6 === 0 ? 1 : 0;
  return `road${mask}_${zebra}_${manhole}`;
}

const LO = 2; // asphalt spans x/y 2..13: 12 px, so a 10 px car fits with a pixel to spare
const HI = 13;

/**
 * One road tile, 16x16. `j` asphalt, `l` curb, `o` lane paint, `W` crosswalk, `q` manhole.
 * The asphalt strip is the same width in every tile so it runs on unbroken; the lane dashes
 * repeat every 8 px, which divides the tile size, so they line up from cell to cell.
 */
export function roadRows(
  mask: number,
  zebra = 0,
  withManhole = false
): string[] {
  const inside = (v: number) => v >= LO && v <= HI;
  const isAsphalt = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return false;
    if (inside(x) && inside(y)) return true;
    if (mask & ROAD_N && inside(x) && y < LO) return true;
    if (mask & ROAD_S && inside(x) && y > HI) return true;
    if (mask & ROAD_W && inside(y) && x < LO) return true;
    if (mask & ROAD_E && inside(y) && x > HI) return true;
    return false;
  };
  const straightNS = mask === (ROAD_N | ROAD_S);
  const straightEW = mask === (ROAD_E | ROAD_W);
  const stripe = (v: number) => ((v - LO) >> 1) % 2 === 0;
  const rows: string[] = [];
  for (let y = 0; y < SIZE; y++) {
    let row = '';
    for (let x = 0; x < SIZE; x++) {
      if (!isAsphalt(x, y)) {
        const touches =
          isAsphalt(x - 1, y) ||
          isAsphalt(x + 1, y) ||
          isAsphalt(x, y - 1) ||
          isAsphalt(x, y + 1);
        row += touches ? 'l' : '.';
        continue;
      }
      let letter = 'j';
      const dash = y % 8 >= 1 && y % 8 <= 4;
      const dashX = x % 8 >= 1 && x % 8 <= 4;
      const mid = (v: number) => v === 7 || v === 8;
      if (straightNS && mid(x) && dash) letter = 'o';
      if (straightEW && mid(y) && dashX) letter = 'o';
      if (withManhole) {
        const circle = (v: number, w: number, a: number, b: number) =>
          v >= a && v < a + 4 && w >= b && w < b + 4;
        const [mx, my] = straightNS ? [3, 6] : [6, 3];
        if (
          circle(x, y, mx, my) &&
          !((x === mx || x === mx + 3) && (y === my || y === my + 3))
        ) {
          letter = 'q';
        }
      }
      if (straightNS || straightEW) {
        const north = zebra & ROAD_N && y <= 3 && stripe(x);
        const south = zebra & ROAD_S && y >= 12 && stripe(x);
        const west = zebra & ROAD_W && x <= 3 && stripe(y);
        const east = zebra & ROAD_E && x >= 12 && stripe(y);
        if (north || south || west || east) letter = 'W';
      }
      row += letter;
    }
    rows.push(row);
  }
  return rows;
}

/** Every road tile that can ever be asked for, by sprite name. */
export function allRoadTiles(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (let mask = 0; mask < 16; mask++) {
    if (!isStraight(mask)) {
      out[`road${mask}_0_0`] = roadRows(mask);
      continue;
    }
    for (let z = 0; z < 16; z++) {
      if ((z & mask) !== z) continue; // crosswalks only on open sides
      out[`road${mask}_${z}_0`] = roadRows(mask, z);
      if (z === 0) out[`road${mask}_0_1`] = roadRows(mask, 0, true);
    }
  }
  return out;
}

// ---- Water ---------------------------------------------------------------------------

/**
 * Which sides of a water cell are more water (same bits as the road mask). Past the board
 * edge the water keeps going, so a pond on the border has no shore there.
 */
export function waterMask(
  isWater: (row: number, col: number) => boolean,
  size: number,
  row: number,
  col: number
): number {
  const water = (r: number, c: number) =>
    r < 0 || c < 0 || r >= size || c >= size ? true : isWater(r, c);
  let mask = 0;
  if (water(row - 1, col)) mask |= ROAD_N;
  if (water(row, col + 1)) mask |= ROAD_E;
  if (water(row + 1, col)) mask |= ROAD_S;
  if (water(row, col - 1)) mask |= ROAD_W;
  return mask;
}

// Concave shore corners: a water cell whose two neighbours on a side are water but whose
// diagonal neighbour is land needs one shore pixel in that corner so the shore line joins up.
export const NOTCH_NE = 1;
export const NOTCH_SE = 2;
export const NOTCH_SW = 4;
export const NOTCH_NW = 8;

/** The notch bits of a water cell (see above). Off the board counts as water. */
export function waterNotch(
  isWater: (row: number, col: number) => boolean,
  size: number,
  row: number,
  col: number
): number {
  const water = (r: number, c: number) =>
    r < 0 || c < 0 || r >= size || c >= size ? true : isWater(r, c);
  const mask = waterMask(isWater, size, row, col);
  const has = (a: number, b: number) => (mask & a) !== 0 && (mask & b) !== 0;
  let notch = 0;
  if (has(ROAD_N, ROAD_E) && !water(row - 1, col + 1)) notch |= NOTCH_NE;
  if (has(ROAD_S, ROAD_E) && !water(row + 1, col + 1)) notch |= NOTCH_SE;
  if (has(ROAD_S, ROAD_W) && !water(row + 1, col - 1)) notch |= NOTCH_SW;
  if (has(ROAD_N, ROAD_W) && !water(row - 1, col - 1)) notch |= NOTCH_NW;
  return notch;
}

/** The tile for a pond cell: `water<mask>_<notch>`. */
export function waterTileName(
  isWater: (row: number, col: number) => boolean,
  size: number,
  row: number,
  col: number
): string {
  return `water${waterMask(isWater, size, row, col)}_${waterNotch(isWater, size, row, col)}`;
}

// Short lighter dashes laid over the water, in two layouts picked per cell. They are a
// separate layer so the tiles stay few, and they never touch the shore.
export const RIPPLE_LAYOUTS: readonly (readonly Pixel[])[] = [
  [
    [3, 4],
    [4, 4],
    [9, 8],
    [10, 8],
    [5, 11],
    [6, 11],
  ],
  [
    [9, 3],
    [10, 3],
    [3, 8],
    [4, 8],
    [8, 12],
    [9, 12],
  ],
];

/** A transparent 16x16 with only the ripple dashes of one layout. */
export function rippleRows(layout: number): string[] {
  return paint([{ letter: 't', pixels: RIPPLE_LAYOUTS[layout % 2] ?? [] }]);
}

/**
 * One water tile, 16x16. `s` water (the water tower's blue), `u` the darker shore line on the
 * sides that are not water. The whole cell is water, so ponds of several cells join up into
 * lakes and rivers, and the corners of a shore are rounded.
 */
export function waterRows(mask: number, notch = 0): string[] {
  const shore = {
    n: !(mask & ROAD_N),
    e: !(mask & ROAD_E),
    s: !(mask & ROAD_S),
    w: !(mask & ROAD_W),
  };
  const last = SIZE - 1;
  const corners = [
    { cx: 0, cy: 0, on: shore.n && shore.w },
    { cx: last, cy: 0, on: shore.n && shore.e },
    { cx: 0, cy: last, on: shore.s && shore.w },
    { cx: last, cy: last, on: shore.s && shore.e },
  ];
  const notches = [
    { bit: NOTCH_NE, x: last, y: 0 },
    { bit: NOTCH_SE, x: last, y: last },
    { bit: NOTCH_SW, x: 0, y: last },
    { bit: NOTCH_NW, x: 0, y: 0 },
  ];
  const rows: string[] = [];
  for (let y = 0; y < SIZE; y++) {
    let row = '';
    for (let x = 0; x < SIZE; x++) {
      let letter = 's';
      if (
        (shore.n && y === 0) ||
        (shore.s && y === last) ||
        (shore.w && x === 0) ||
        (shore.e && x === last)
      ) {
        letter = 'u';
      }
      for (const { cx, cy, on } of corners) {
        if (!on) continue;
        const dx = Math.abs(x - cx);
        const dy = Math.abs(y - cy);
        if (dx + dy < 2) letter = '.';
        else if (dx === 1 && dy === 1) letter = 'u';
      }
      for (const n of notches) {
        if (notch & n.bit && x === n.x && y === n.y) letter = 'u';
      }
      row += letter;
    }
    rows.push(row);
  }
  return rows;
}

/** Every water tile that can ever be asked for, by sprite name. */
export function allWaterTiles(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (let mask = 0; mask < 16; mask++) {
    // A notch only exists where both sides next to its corner are water.
    const valid = [
      [NOTCH_NE, ROAD_N | ROAD_E],
      [NOTCH_SE, ROAD_S | ROAD_E],
      [NOTCH_SW, ROAD_S | ROAD_W],
      [NOTCH_NW, ROAD_N | ROAD_W],
    ]
      .filter(([, need]) => (mask & (need ?? 0)) === need)
      .map(([bit]) => bit ?? 0);
    for (let sub = 0; sub < 1 << valid.length; sub++) {
      let notch = 0;
      valid.forEach((bit, i) => {
        if (sub & (1 << i)) notch |= bit;
      });
      out[`water${mask}_${notch}`] = waterRows(mask, notch);
    }
  }
  return out;
}

// ---- Cars ----------------------------------------------------------------------------

export interface Lane {
  /** Direction of travel along the road. */
  readonly axis: 'v' | 'h';
  /** First cell of the straight run (row for a vertical lane's top, col for horizontal's left). */
  readonly row: number;
  readonly col: number;
  /** Length in cells. */
  readonly length: number;
}

/**
 * Straight runs of road at least `min` cells long, longest first (ties go to the lower
 * position, so the order never depends on anything but the map).
 */
export function findLanes(
  isRoad: (row: number, col: number) => boolean,
  size: number,
  min = 3
): Lane[] {
  const lanes: Lane[] = [];
  for (let c = 0; c < size; c++) {
    let r = 0;
    while (r < size) {
      if (!isRoad(r, c)) {
        r++;
        continue;
      }
      let end = r;
      while (end < size && isRoad(end, c)) end++;
      if (end - r >= min)
        lanes.push({ axis: 'v', row: r, col: c, length: end - r });
      r = end;
    }
  }
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!isRoad(r, c)) {
        c++;
        continue;
      }
      let end = c;
      while (end < size && isRoad(r, end)) end++;
      if (end - c >= min)
        lanes.push({ axis: 'h', row: r, col: c, length: end - c });
      c = end;
    }
  }
  return lanes.sort(
    (a, b) =>
      b.length - a.length ||
      a.row - b.row ||
      a.col - b.col ||
      (a.axis < b.axis ? -1 : 1)
  );
}

export interface CarPlan {
  readonly lane: Lane;
  /** 0..2, which car sprite. */
  readonly kind: number;
  /** Fraction of a full trip to start ahead, so cars on one lane stay spaced out. */
  readonly phase: number;
  /** Seconds for a whole trip along the lane. */
  readonly seconds: number;
}

/**
 * Up to `count` cars spread over the longest lanes (at most one lane each until every
 * lane has a car, then they share). Cars on the same lane go the same way at the same
 * speed with even spacing, so they never overlap.
 */
export function planCars(lanes: readonly Lane[], count = 3): CarPlan[] {
  if (lanes.length === 0) return [];
  const used = Math.min(count, lanes.length);
  const perLane = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const idx = i % used;
    perLane.set(idx, (perLane.get(idx) ?? 0) + 1);
  }
  const plans: CarPlan[] = [];
  let kind = 0;
  for (const [idx, n] of perLane) {
    const lane = lanes[idx];
    if (!lane) continue;
    // About one cell every 1.1 s: calm.
    const seconds = (lane.length + 1) * 1.1;
    for (let j = 0; j < n; j++) {
      plans.push({ lane, kind: kind++ % 3, phase: j / n, seconds });
    }
  }
  return plans;
}
