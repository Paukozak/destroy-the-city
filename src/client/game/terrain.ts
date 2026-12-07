// How the floor of the city is drawn: pavement, sidewalks next to roads, grass patches,
// and road tiles that join up with their neighbours. Client only, pure and deterministic:
// the look of a cell depends only on its row/col and on which neighbours are roads, never
// on a random number or the clock. Nothing here touches the simulation.
//
// Letters: P pavement, D pavement joint/speck, G/H grass patch, W crosswalk paint,
// Road tiles use the thumbnail palette: l curb (dark teal), j asphalt (purple), o lane paint
// (yellow), and W for crosswalk paint (cream).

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
] as const;
export type GroundSprite = (typeof GROUND_SPRITES)[number];

/**
 * Which floor tile an empty cell gets. Cells that touch a road are sidewalk (paving joints,
 * now and then a planter). The rest is plain pavement with a few specks and,
 * rarely, a patch of grass. All of it stays low contrast so elements always stand out.
 */
export function groundSprite(
  row: number,
  col: number,
  nextToRoad: boolean
): GroundSprite {
  const roll = hashCell(row, col) % 100;
  if (nextToRoad) {
    return roll < 85 ? 'walk0' : 'walk1';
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
  // Sidewalk: paving joints only, or joints plus a planter.
  walk0: paint([{ letter: 'D', pixels: joints() }]),
  walk1: paint([
    { letter: 'D', pixels: joints() },
    { letter: 'H', pixels: block(10, 10, 5, 5) },
    { letter: 'G', pixels: block(11, 11, 3, 3) },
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
 * The tile for a road cell, as a sprite name: `road<mask>_<crosswalks>`.
 * Crosswalks (a bit per side) appear on a straight road right next to a junction.
 * Everything else is plain.
 */
export function roadTileName(
  isRoad: (row: number, col: number) => boolean,
  size: number,
  row: number,
  col: number
): string {
  const mask = roadMask(isRoad, size, row, col);
  if (!isStraight(mask)) return `road${mask}_0`;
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
  return `road${mask}_${zebra}`;
}

const LO = 2; // asphalt spans x/y 2..13: 12 px, so a 10 px car fits with a pixel to spare
const HI = 13;

/**
 * One road tile, 16x16. `j` asphalt, `l` curb, `o` lane paint, `W` crosswalk.
 * The asphalt strip is the same width in every tile so it runs on unbroken; the lane dashes
 * repeat every 8 px, which divides the tile size, so they line up from cell to cell.
 */
export function roadRows(mask: number, zebra = 0): string[] {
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
      out[`road${mask}_0`] = roadRows(mask);
      continue;
    }
    for (let z = 0; z < 16; z++) {
      if ((z & mask) !== z) continue; // crosswalks only on open sides
      out[`road${mask}_${z}`] = roadRows(mask, z);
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

type Step = readonly [number, number];

/** Heading of each move as [row, col]; the sprite faces up, so up is 0 degrees. */
const HEADINGS: readonly { step: Step; angle: number }[] = [
  { step: [-1, 0], angle: 0 },
  { step: [0, 1], angle: 90 },
  { step: [1, 0], angle: 180 },
  { step: [0, -1], angle: 270 },
];

/** A road from one edge of the board to another, cell by cell. */
export type Route = readonly Step[];

/** The edge directions a border cell looks out of (a corner has two). */
function outwardSteps(row: number, col: number, size: number): Step[] {
  const out: Step[] = [];
  if (row === 0) out.push([-1, 0]);
  if (col === size - 1) out.push([0, 1]);
  if (row === size - 1) out.push([1, 0]);
  if (col === 0) out.push([0, -1]);
  return out;
}

/** Shortest road path between two cells (fixed neighbor order, so it never varies), or null. */
function roadPath(
  isRoad: (row: number, col: number) => boolean,
  size: number,
  from: Step,
  to: Step
): Step[] | null {
  const key = (r: number, c: number) => r * size + c;
  const prev = new Map<number, number>([[key(from[0], from[1]), -1]]);
  const queue: Step[] = [from];
  for (let q = 0; q < queue.length; q++) {
    const [r, c] = queue[q] as Step;
    if (r === to[0] && c === to[1]) {
      const path: Step[] = [];
      let k = key(r, c);
      while (k !== -1) {
        path.push([Math.floor(k / size), k % size]);
        k = prev.get(k) ?? -1;
      }
      return path.reverse();
    }
    for (const { step } of HEADINGS) {
      const nr = r + step[0];
      const nc = c + step[1];
      if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
      if (!isRoad(nr, nc) || prev.has(key(nr, nc))) continue;
      prev.set(key(nr, nc), key(r, c));
      queue.push([nr, nc]);
    }
  }
  return null;
}

/**
 * Roads that cross the whole board: they start at a street that meets the edge and end at
 * another one, turning at junctions if they have to. Cars drive these end to end, so a car
 * that comes in leaves by the other side (it never vanishes halfway). Cross-board routes
 * first, then longest, at most `max` routes and no two share a door.
 */
export function findRoutes(
  isRoad: (row: number, col: number) => boolean,
  size: number,
  max = 2
): Route[] {
  // A door is a road cell on the border with the street running straight inward from it.
  const doors: { cell: Step; out: Step }[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isRoad(r, c)) continue;
      for (const out of outwardSteps(r, c, size)) {
        if (isRoad(r - out[0], c - out[1])) doors.push({ cell: [r, c], out });
      }
    }
  }
  const found: { route: Route; opposite: boolean }[] = [];
  for (let i = 0; i < doors.length; i++) {
    for (let j = i + 1; j < doors.length; j++) {
      const a = doors[i] as (typeof doors)[number];
      const b = doors[j] as (typeof doors)[number];
      if (a.cell[0] === b.cell[0] && a.cell[1] === b.cell[1]) continue;
      const path = roadPath(isRoad, size, a.cell, b.cell);
      if (path === null || path.length < 3) continue;
      // The first and last moves must be the straight ones through the doors.
      const second = path[1] as Step;
      const beforeLast = path[path.length - 2] as Step;
      if (
        second[0] !== a.cell[0] - a.out[0] ||
        second[1] !== a.cell[1] - a.out[1]
      )
        continue;
      if (
        beforeLast[0] !== b.cell[0] - b.out[0] ||
        beforeLast[1] !== b.cell[1] - b.out[1]
      )
        continue;
      found.push({
        route: path,
        opposite: a.out[0] === -b.out[0] && a.out[1] === -b.out[1],
      });
    }
  }
  found.sort(
    (x, y) =>
      Number(y.opposite) - Number(x.opposite) ||
      y.route.length - x.route.length ||
      (x.route[0] as Step)[0] - (y.route[0] as Step)[0] ||
      (x.route[0] as Step)[1] - (y.route[0] as Step)[1]
  );
  const chosen: Route[] = [];
  const usedDoors = new Set<number>();
  for (const { route } of found) {
    const first = route[0] as Step;
    const end = route[route.length - 1] as Step;
    const a = first[0] * size + first[1];
    const b = end[0] * size + end[1];
    if (usedDoors.has(a) || usedDoors.has(b)) continue;
    usedDoors.add(a);
    usedDoors.add(b);
    chosen.push(route);
    if (chosen.length >= max) break;
  }
  return chosen;
}

/**
 * The same trip by another way: a road path between the same two doors that avoids the
 * middle of `route` (not the cells next to its two straight stubs, a junction sits there) (a ring street has two sides). Null when there is no other way, so a
 * plain street keeps both directions on itself.
 */
export function alternativeRoute(
  isRoad: (row: number, col: number) => boolean,
  size: number,
  route: Route
): Route | null {
  if (route.length < 7) return null;
  const blocked = new Set<number>();
  for (let i = 3; i < route.length - 3; i++) {
    const [r, c] = route[i] as Step;
    blocked.add(r * size + c);
  }
  const first = route[0] as Step;
  const last = route[route.length - 1] as Step;
  const alt = roadPath(
    (r, c) => isRoad(r, c) && !blocked.has(r * size + c),
    size,
    first,
    last
  );
  if (alt === null) return null;
  const same = (a: Step, b: Step) => a[0] === b[0] && a[1] === b[1];
  // It has to leave and arrive through the same straight bits of street.
  if (!same(alt[1] as Step, route[1] as Step)) return null;
  if (!same(alt[alt.length - 2] as Step, route[route.length - 2] as Step))
    return null;
  return alt;
}

type Heading = (typeof HEADINGS)[number];

function headingOf(from: Step, to: Step): Heading {
  return (
    HEADINGS.find(
      (h) =>
        h.step[0] === Math.sign(to[0] - from[0]) &&
        h.step[1] === Math.sign(to[1] - from[1])
    ) ?? (HEADINGS[0] as Heading)
  );
}

/**
 * CSS keyframes for driving a route from just outside its first door to just outside its
 * last one. Only the corners are listed; a turn is a quick rotation on the spot. Positions
 * are in cells (the CSS multiplies them by `--cell`), the angle is unwrapped so the car
 * always turns the short way.
 */
export function routeKeyframes(name: string, route: Route): string {
  const first = route[0] as Step;
  const last = route[route.length - 1] as Step;
  let heading = headingOf(first, route[1] as Step);
  const lead = heading.step;
  const tail = headingOf(route[route.length - 2] as Step, last).step;
  // Waypoints: start outside, every cell where the heading changes, end outside.
  const points: Step[] = [[first[0] - lead[0], first[1] - lead[1]], first];
  for (let i = 1; i < route.length - 1; i++) {
    const a = headingOf(route[i - 1] as Step, route[i] as Step);
    const b = headingOf(route[i] as Step, route[i + 1] as Step);
    if (a !== b) points.push(route[i] as Step);
  }
  points.push(last, [last[0] + tail[0], last[1] + tail[1]]);
  const total = route.length + 1;
  let angle = heading.angle;
  let travelled = 0;
  const frame = (pct: number, p: Step, a: number) =>
    `${pct.toFixed(3)}%{transform:translate(calc(var(--cell) * ${p[1]}),calc(var(--cell) * ${p[0]})) rotate(${a}deg)}`;
  const frames: string[] = [frame(0, points[0] as Step, angle)];
  for (let k = 1; k < points.length; k++) {
    const from = points[k - 1] as Step;
    const to = points[k] as Step;
    travelled += Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);
    const pct = (travelled / total) * 100;
    frames.push(frame(pct, to, angle));
    const after = points[k + 1];
    if (after !== undefined) {
      const turn = headingOf(to, after);
      if (turn !== heading) {
        const cross =
          heading.step[0] * turn.step[1] - heading.step[1] * turn.step[0];
        angle -= cross * 90;
        heading = turn;
        frames.push(frame(Math.min(pct + 0.02, 100), to, angle));
      }
    }
  }
  return `@keyframes ${name}{${frames.join('')}}`;
}

export interface CarTrip {
  /** Name of the keyframes this car follows. */
  readonly name: string;
  /** 0..2, which car sprite. */
  readonly kind: number;
  /** Fraction of a full trip to start ahead, so cars on one route stay spaced out. */
  readonly phase: number;
  /** Seconds for a whole trip. */
  readonly seconds: number;
}

export interface CarPlan {
  /** All the @keyframes the cars need, one per route and way of travel. */
  readonly css: string;
  readonly cars: readonly CarTrip[];
}

/**
 * Up to `count` cars on the roads that cross the board. Cars on one route and way go at
 * the same speed with even spacing, so they never overlap; each way of a route has its own
 * keyframes (the lane side, for right-hand traffic, is done in the CSS).
 */
export function planCars(
  isRoad: (row: number, col: number) => boolean,
  size: number,
  count = 5
): CarPlan {
  const routes = findRoutes(isRoad, size);
  if (routes.length === 0) return { css: '', cars: [] };
  // Alternate ways: route 0 one way, then back (round the other side of a ring street if
  // there is one), then route 1 the same.
  const ways = routes.flatMap((route, i) => [
    { name: `trip-${i}-a`, route },
    {
      name: `trip-${i}-b`,
      route: [...(alternativeRoute(isRoad, size, route) ?? route)].reverse(),
    },
  ]);
  const used = Math.min(count, ways.length);
  const perWay: number[] = Array.from({ length: used }, () => 0);
  for (let i = 0; i < count; i++) {
    perWay[i % used] = (perWay[i % used] ?? 0) + 1;
  }
  const cars: CarTrip[] = [];
  const css: string[] = [];
  let kind = 0;
  perWay.forEach((n, w) => {
    const way = ways[w];
    if (way === undefined) return;
    css.push(routeKeyframes(way.name, way.route));
    // About one cell every 1.1 s: calm.
    const seconds = (way.route.length + 1) * 1.1;
    for (let j = 0; j < n; j++) {
      cars.push({ name: way.name, kind: kind++ % 3, phase: j / n, seconds });
    }
  });
  return { css: css.join(''), cars };
}
