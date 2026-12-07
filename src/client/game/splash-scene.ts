// The picture on the feed card, drawn in code like the thumbnail
// (docs/reference/destroy-the-city-thumbnail.png): a skyline across a ground strip with a road,
// buildings of different heights overlapping each other, and an explosion starburst behind the
// tall tower. Flat fills, ONE dark outline around the whole silhouette, no shadows or gradients.
//
// Everything is a grid of letters (the thumbnail sprite palette), so it can be tested and
// rendered as crisp SVG rectangles. Only static art is here; the flames and smoke that animate
// are returned as separate overlays (see splashOverlays).

import { SPRITES, SPRITE_PALETTE } from './thumbnail-sprites';
import type { SpriteName } from './thumbnail-sprites';

export const SCENE_W = 288;
export const SCENE_H = 192;
/** The first row of the ground strip (its teal curb). Buildings stand on the row above. */
export const GROUND_Y = 176;

type Canvas = string[][];
type Rows = readonly string[];

const blank = (): Canvas =>
  Array.from({ length: SCENE_H }, () => Array<string>(SCENE_W).fill('.'));

function blit(canvas: Canvas, rows: Rows, x: number, y: number): void {
  rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      const ch = row.charAt(dx);
      const px = x + dx;
      const py = y + dy;
      if (ch === '.' || px < 0 || px >= SCENE_W || py < 0 || py >= SCENE_H) {
        continue;
      }
      (canvas[py] as string[])[px] = ch;
    }
  });
}

const frame = (name: SpriteName, i = 0): Rows => SPRITES[name][i] as Rows;

/** The tall tower: the thumbnail tower with its window floors repeated. */
function tallTower(floors: number): Rows {
  const t = frame('tower');
  const body = t.slice(5, 15);
  return [
    ...t.slice(0, 5),
    ...Array.from({ length: floors }, () => body).flat(),
    ...t.slice(15),
  ];
}

/** The water tower on long legs, so it stands above the houses. */
function tallWaterTower(legs: number): Rows {
  const t = frame('waterTower');
  return [
    ...t.slice(0, 11),
    ...Array.from({ length: legs }, () => t[11] as string),
  ];
}

/**
 * The explosion: a spiky purple halo (checkered, like the thumbnail), an orange star, a yellow
 * core and a cream center. `spikes` points; the radius swings between 55% and 100% of `r`.
 */
function burst(canvas: Canvas, cx: number, cy: number, r: number): void {
  const spikes = 9;
  const radius = (angle: number, scale: number): number => {
    const wave = Math.abs(Math.cos((angle * spikes) / 2));
    return r * scale * (0.55 + 0.45 * wave);
  };
  const layers: [string, number, boolean][] = [
    ['k', 1, true], // purple halo, checkered
    ['e', 0.72, false],
    ['o', 0.46, false],
    ['g', 0.2, false],
  ];
  for (const [color, scale, checker] of layers) {
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (y < 0 || y >= GROUND_Y || x < 0 || x >= SCENE_W) continue;
        if (checker && (x + y) % 2 !== 0) continue;
        const angle = Math.atan2(y - cy, x - cx);
        if (Math.hypot(x - cx, y - cy) <= radius(angle, scale)) {
          (canvas[y] as string[])[x] = color;
        }
      }
    }
  }
}

/** One item of the skyline. */
interface Piece {
  readonly rows: Rows;
  readonly x: number;
  /** Top row, unless `base` is given. */
  readonly y?: number;
}

/** Where fire and smoke go (top-left of a 16x16 sprite). Used by the overlays. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

const STEP = 14;
const TOP = GROUND_Y - 16; // top row of a 16 px sprite standing on the ground

/** The front row, left to right, like the thumbnail. `burning` ones get an animated flame. */
const ROW: readonly { name: SpriteName; burning: boolean }[] = [
  { name: 'ruins', burning: false },
  { name: 'ruins', burning: false },
  { name: 'house', burning: true },
  { name: 'tree', burning: true },
  { name: 'tree', burning: true },
  { name: 'house', burning: true },
  { name: 'tree', burning: false },
  { name: 'house', burning: false },
  { name: 'tree', burning: false },
  { name: 'tree', burning: false },
  { name: 'house', burning: false },
  { name: 'tank', burning: true },
  { name: 'depot', burning: true },
  { name: 'ruins', burning: true },
];

/** Back row: trees and houses a little higher, drawn first so the front row overlaps them. */
const BACK: readonly Piece[] = [7, 35, 63, 91, 119, 147].map((x, i) => ({
  rows: frame(i % 2 === 0 ? 'tree' : 'house'),
  x,
  y: TOP - 5,
}));

const FRONT: readonly Piece[] = ROW.map((r, i) => ({
  rows: frame(r.name),
  x: i * STEP,
}));

const WATER = tallWaterTower(14);
const TOWER = tallTower(4);
const AFTER: readonly Piece[] = [
  { rows: frame('hospital'), x: 251 },
  { rows: frame('house'), x: 266 },
];

/** The starburst: right of the tall tower, above the hospital, like the thumbnail. */
export const BURST = { x: 262, y: 138, r: 34 } as const;

function place(canvas: Canvas, p: Piece): void {
  blit(canvas, p.rows, p.x, p.y ?? GROUND_Y - p.rows.length);
}

/** A dark outline (letter q) on every empty pixel that touches a drawn one. */
function outline(canvas: Canvas): void {
  const marks: [number, number][] = [];
  for (let y = 0; y < SCENE_H; y++) {
    for (let x = 0; x < SCENE_W; x++) {
      if ((canvas[y] as string[])[x] !== '.') continue;
      const near = [
        canvas[y - 1]?.[x],
        canvas[y + 1]?.[x],
        canvas[y]?.[x - 1],
        canvas[y]?.[x + 1],
      ];
      if (near.some((c) => c !== undefined && c !== '.' && c !== 'q')) {
        marks.push([x, y]);
      }
    }
  }
  for (const [x, y] of marks) (canvas[y] as string[])[x] = 'q';
}

/** The static scene as rows of letters. */
export function buildScene(): string[] {
  const canvas = blank();
  burst(canvas, BURST.x, BURST.y, BURST.r);
  for (const p of BACK) place(canvas, p);
  for (const p of FRONT) place(canvas, p);
  place(canvas, { rows: WATER, x: 221 });
  place(canvas, { rows: TOWER, x: 236 });
  for (const p of AFTER) place(canvas, p);
  // Ground strip: a teal curb and a purple road with yellow lane dashes.
  for (let x = 0; x < SCENE_W; x++) {
    (canvas[GROUND_Y] as string[])[x] = 'i';
    for (let y = GROUND_Y + 1; y < SCENE_H; y++) {
      (canvas[y] as string[])[x] = 'j';
    }
  }
  for (let x = 6; x < SCENE_W; x += 24) {
    for (let dx = 0; dx < 10 && x + dx < SCENE_W; dx++) {
      (canvas[GROUND_Y + 9] as string[])[x + dx] = 'o';
      (canvas[GROUND_Y + 10] as string[])[x + dx] = 'o';
    }
  }
  outline(canvas);
  return canvas.map((row) => row.join(''));
}

/** Flames sit on the burning pieces of the row, smoke rises above some of them. */
export const FLAMES: readonly Spot[] = ROW.flatMap((r, i) =>
  r.burning ? [{ x: i * STEP, y: TOP - (r.name === 'tree' ? 11 : 9) }] : []
);
export const SMOKES: readonly Spot[] = [
  { x: 6, y: TOP - 40 },
  { x: 64, y: TOP - 46 },
  { x: 118, y: TOP - 38 },
  { x: 176, y: TOP - 46 },
  { x: 204, y: TOP - 52 },
];

export const flameFrames = (): readonly Rows[] =>
  SPRITES.flame.map((f) => f as Rows);
export const smokeFrames = (): readonly Rows[] =>
  SPRITES.smoke.map((f) => f as Rows);

/** Rows of letters -> one SVG path per color. */
export function scenePaths(
  rows: Rows,
  ox = 0,
  oy = 0
): { color: string; d: string }[] {
  const paths = new Map<string, string>();
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const letter = row.charAt(x);
      let end = x;
      while (end < row.length && row.charAt(end) === letter) end++;
      const color = SPRITE_PALETTE[letter];
      if (color !== undefined) {
        paths.set(
          color,
          `${paths.get(color) ?? ''}M${x + ox} ${y + oy}h${end - x}v1h-${end - x}z`
        );
      }
      x = end;
    }
  });
  return [...paths].map(([color, d]) => ({ color, d }));
}
