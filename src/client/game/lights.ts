// The little lights that make the city feel alive: windows that go on and off, a blinking
// beacon on top of each big building, and street lamps along the roads.
//
// They are overlays: transparent 16x16 sprites drawn on top of the building (see the `.fx`
// rules in game.css). They use the board's thumbnail palette (yellow `o`, gray `m`), never an
// orange, so fire stays the loudest thing, and they only show on intact buildings.
// Pure data, so a test can check it without a browser.

import { SPRITE_SIZE } from './thumbnail-sprites';
import type { FlammableElement } from '../../shared/sim';

type Spot = readonly [x: number, y: number];

/** A transparent 16x16 sprite with `letter` at every spot, and `w` x `h` blocks. */
function dots(letter: string, spots: readonly Spot[], w = 1, h = 1): string[] {
  const rows = Array.from({ length: SPRITE_SIZE }, () =>
    '.'.repeat(SPRITE_SIZE).split('')
  );
  for (const [x, y] of spots) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const row = rows[y + dy];
        if (row && x + dx < SPRITE_SIZE) row[x + dx] = letter;
      }
    }
  }
  return rows.map((r) => r.join(''));
}

const merge = (...sprites: string[][]): string[] =>
  Array.from({ length: SPRITE_SIZE }, (_, y) =>
    Array.from({ length: SPRITE_SIZE }, (_, x) => {
      for (const s of sprites) {
        const ch = s[y]?.charAt(x) ?? '.';
        if (ch !== '.') return ch;
      }
      return '.';
    }).join('')
  );

// The house windows are teal (`i`): a 3x3 on the left and a 2x2 on the right. "Lit" is yellow.
const HOUSE_LEFT = dots('o', [[3, 10]], 3, 3);
const HOUSE_RIGHT = dots('o', [[11, 10]], 2, 2);

// The tower windows are already yellow. "Off" paints them the wall color (gray `m`).
const TOWER_A = dots('m', [[5, 6]], 2, 2);
const TOWER_B = dots('m', [[9, 9]], 2, 2);
const TOWER_C = dots('m', [[5, 12]], 2, 2);

const LAMP_POOL = merge(
  dots('D', [[8, 12]], 8, 2),
  dots('D', [[9, 10]], 6, 1),
  dots('D', [[9, 14]], 6, 1)
);

export const FX_SPRITES: Readonly<Record<string, string[]>> = {
  fxHouseL: HOUSE_LEFT,
  fxHouseR: HOUSE_RIGHT,
  fxHouseLR: merge(HOUSE_LEFT, HOUSE_RIGHT),
  fxTowerA: TOWER_A,
  fxTowerB: TOWER_B,
  fxTowerC: TOWER_C,
  // Beacons: a 2x2 yellow light at the top of each big building.
  fxBeaconTower: dots('o', [[7, 0]], 2, 2),
  fxBeaconTank: dots('o', [[7, 1]], 2, 1),
  fxBeaconDepot: dots('o', [[11, 0]], 2, 2),
  fxBeaconWater: dots('o', [[7, 1]], 2, 1),
  fxBeaconHospitalL: dots('o', [[0, 3]], 2, 2),
  fxBeaconHospitalR: dots('o', [[14, 3]], 2, 2),
  // A street lamp on the right edge of a cell: a pole and a light, bright then dim.
  // The cell on the other side of the road gets it mirrored by CSS.
  // A flat pool of light on the ground at its foot (the paving joint color, a step lighter).
  fxLamp0: merge(
    dots('o', [[13, 6]], 2, 2),
    dots('m', [[14, 8]], 1, 6),
    LAMP_POOL
  ),
  fxLamp1: merge(
    dots('h', [[13, 6]], 2, 2),
    dots('m', [[14, 8]], 1, 6),
    LAMP_POOL
  ),
};

/** Which looping effects an element has. Only intact elements show them. */
export type FxKind =
  'house' | 'tower' | 'hospital' | 'tank' | 'depot' | 'watertower';

export function fxKind(element: string): FxKind | null {
  switch (element as FlammableElement) {
    case 'house':
    case 'tower':
    case 'hospital':
    case 'tank':
    case 'depot':
    case 'watertower':
      return element as FxKind;
    default:
      return null;
  }
}

/**
 * A lamp stands on a floor cell with road on its east or west side, one in five of them, so
 * they never form a wall of lights. Returns which side the road is on, or null for no lamp.
 */
export function lampSide(
  hash: number,
  roadEast: boolean,
  roadWest: boolean
): 'e' | 'w' | null {
  if (hash % 5 !== 0) return null;
  if (roadEast) return 'e';
  if (roadWest) return 'w';
  return null;
}
