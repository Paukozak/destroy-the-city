// Pixel art. The buildings, trees, fire, ruins, smoke and cars come from the thumbnail
// (thumbnail-sprites.ts, 16x16, flat fills). The floor, the pond and the little tool icons
// are drawn in code in the same style. Everything is 16x16 and becomes an SVG data URL, so
// there are no image assets and it scales crisply with `image-rendering: pixelated`.

import { DECOR_SPRITES } from './decor';
import { FX_SPRITES } from './lights';
import {
  allRoadTiles,
  allWaterTiles,
  GROUND_TILES,
  rippleRows,
  waterRows,
} from './terrain';
import {
  SPRITE_PALETTE,
  SPRITE_SIZE,
  SPRITES as THUMBNAIL,
} from './thumbnail-sprites';

export { SPRITE_SIZE };

/** The UI palette: window, chips, buttons. The board uses the colors below as well. */
export const PALETTE = {
  navyDark: '#120C33',
  navy: '#1B1446',
  purple: '#3C2A8F',
  orange: '#F47B2A',
  teal: '#5ED4C6',
  cream: '#F1E3C2',
} as const;

/**
 * Extra colors for the city floor: a night city, like the thumbnail (dark navy ground, purple
 * roads). They are very low contrast: every element and every effect is brighter or more
 * saturated than these, and fire is the loudest thing on the board.
 */
export const GROUND_COLORS = {
  pave: '#120C33', // the base color of every cell (CSS --pave): the palette's darkest navy
  paveDark: '#241B64', // paving joints and specks, a small step lighter than the base
  patch: '#122641', // grass patches and planters, a touch of dark blue-green
  patchDark: '#152C4C',
  crosswalk: '#F1E3C2', // paint on the road
  // City lots (see decor.ts). Still dark and cool: every element is far brighter.
  plaza: '#1A1455', // paving slabs of a plaza
  asphalt: '#1B1842', // parking lots
  lotLine: '#34316B', // painted parking lines
  grass: '#103A44', // a park lawn
  grassTuft: '#124456', // tufts on the lawn
} as const;

/**
 * The ground of a wet cell: the floor pulled a little toward blue. It is only a background
 * color (the sprite on top is untouched) and it stays well below any element in contrast.
 */
export const WET_TINT = '#122055';

/** Letter -> color. `.` is transparent. The thumbnail letters are a-v; the floor uses these. */
export const LETTERS: Readonly<Record<string, string>> = {
  ...SPRITE_PALETTE,
  P: GROUND_COLORS.pave,
  D: GROUND_COLORS.paveDark,
  G: GROUND_COLORS.patch,
  H: GROUND_COLORS.patchDark,
  W: GROUND_COLORS.crosswalk,
  S: GROUND_COLORS.plaza,
  A: GROUND_COLORS.asphalt,
  L: GROUND_COLORS.lotLine,
  N: GROUND_COLORS.grass,
  M: GROUND_COLORS.grassTuft,
};

const BLANK = '.'.repeat(SPRITE_SIZE);

/** Centers a smaller grid in 16x16. */
function pad(rows: readonly string[]): string[] {
  const w = rows[0]?.length ?? 0;
  const left = Math.floor((SPRITE_SIZE - w) / 2);
  const top = Math.floor((SPRITE_SIZE - rows.length) / 2);
  const out = rows.map(
    (r) =>
      '.'.repeat(left) + r + '.'.repeat(Math.max(0, SPRITE_SIZE - left - w))
  );
  return [
    ...Array.from({ length: top }, () => BLANK),
    ...out,
    ...Array.from(
      { length: Math.max(0, SPRITE_SIZE - top - rows.length) },
      () => BLANK
    ),
  ];
}

/** Old icons were drawn with the letters of the first palette; map them to the new ones. */
function recolor(rows: readonly string[]): string[] {
  const map: Record<string, string> = {
    o: 'q',
    p: 'j',
    O: 'e',
    t: 'n',
    c: 'g',
  };
  return rows.map((row) => [...row].map((ch) => map[ch] ?? ch).join(''));
}

/** Adds a 1 px dark outline around the sprite (inside the 16x16 frame). */
function outlined(rows: readonly string[]): string[] {
  const at = (x: number, y: number) => rows[y]?.charAt(x) || '.';
  return rows.map((row, y) =>
    [...row]
      .map((ch, x) => {
        if (ch !== '.') return ch;
        const near =
          at(x - 1, y) !== '.' ||
          at(x + 1, y) !== '.' ||
          at(x, y - 1) !== '.' ||
          at(x, y + 1) !== '.';
        return near ? 'q' : '.';
      })
      .join('')
  );
}

// Wet ground: three tiny droplets (light on top, blue below). Two layouts, picked per cell,
// so a wet 3x3 does not look stamped.
function drops(spots: readonly (readonly [number, number])[]): string[] {
  const rows = Array.from({ length: SPRITE_SIZE }, () =>
    '.'.repeat(SPRITE_SIZE).split('')
  );
  for (const [x, y] of spots) {
    const top = rows[y];
    const bottom = rows[y + 1];
    if (top) top[x] = 't';
    if (bottom) bottom[x] = 's';
  }
  return rows.map((r) => r.join(''));
}

// A ripple: a hollow square ring with cut corners, growing over three frames.
function ring(size: number, letter: string): string[] {
  const x0 = (SPRITE_SIZE - size) / 2;
  const rows = Array.from({ length: SPRITE_SIZE }, () =>
    '.'.repeat(SPRITE_SIZE).split('')
  );
  const cut = size > 4 ? 2 : 1;
  for (let i = 0; i < size; i++) {
    for (const [x, y] of [
      [x0 + i, x0],
      [x0 + i, x0 + size - 1],
      [x0, x0 + i],
      [x0 + size - 1, x0 + i],
    ] as const) {
      const dx = Math.min(x - x0, x0 + size - 1 - x);
      const dy = Math.min(y - x0, x0 + size - 1 - y);
      if (dx + dy < cut) continue; // the corner pixels
      const row = rows[y];
      if (row) row[x] = letter;
    }
  }
  return rows.map((r) => r.join(''));
}

// Tool icons (drawn small, centered in 16x16).
const METEOR = pad(
  recolor([
    '..............',
    '.O............',
    '..O...........',
    '...O...oooo...',
    '.O..O.occcco..',
    '..O..occcccco.',
    '...O.occcccco.',
    '.....occcccco.',
    '......occcco..',
    '.......oooo...',
    '..............',
    '..............',
    '..............',
    '..............',
  ])
);

// HOW TO PLAY icons (16x16 with a 1 px dark outline): a target and an explosion.
// Drawn from a distance rule so they stay symmetric.
function disc(pick: (dx: number, dy: number) => string): string[] {
  const rows: string[] = [];
  for (let y = 0; y < 14; y++) {
    let row = '';
    for (let x = 0; x < 14; x++) row += pick(x - 6.5, y - 6.5);
    rows.push(row);
  }
  return outlined(pad(rows));
}
const TARGET = disc((dx, dy) => {
  const d = Math.hypot(dx, dy);
  if (d < 1.9) return 'e';
  if (d < 3.0) return 'g';
  if (d < 4.4) return 'e';
  if (d < 6.6) return 'g';
  return '.';
});
const BLAST = disc((dx, dy) => {
  const d = Math.hypot(dx, dy);
  const spike = 4.6 + 2.2 * Math.abs(Math.cos(4 * Math.atan2(dy, dx)));
  if (d > spike) return '.';
  if (d < 1.8) return 'g';
  return d < spike * 0.62 ? 'o' : 'e';
});

const RAIN = pad(
  recolor([
    '..............',
    '....oooo......',
    '...ottttoo....',
    '..otttttttoo..',
    '..ottttttttto.',
    '..ottttttttto.',
    '...oooooooooo.',
    '..............',
    '...c...c...c..',
    '...c...c...c..',
    '..............',
    '.....c...c....',
    '.....c...c....',
    '..............',
  ])
);

const BULLDOZER = pad(
  recolor([
    '..............',
    '..............',
    '.....oooo.....',
    '.....oOOOo....',
    '.oo..oOccOo...',
    '.oOo.oOOOOoo..',
    '.oOooOOOOOOOo.',
    '.oOOOOOOOOOOo.',
    '.oooppppppppo.',
    '...oppppppppo.',
    '....oooooooo..',
    '..............',
    '..............',
    '..............',
  ])
);

const WIND = pad(
  recolor([
    '..............',
    '..............',
    '...ccccccc....',
    '..........c...',
    '...........c..',
    '..cccccccccc..',
    '..............',
    '.cccccccc.....',
    '.........c....',
    '..........c...',
    '...ccccccc....',
    '..............',
    '..............',
    '..............',
  ])
);

/** Points east. CSS rotates it for the other directions. */
const ARROW = pad(
  recolor([
    '..............',
    '..............',
    '......o.......',
    '......oo......',
    '..oooooOoo....',
    '..oOOOOOOOo...',
    '..oOOOOOOOOo..',
    '..oOOOOOOOOo..',
    '..oOOOOOOOo...',
    '..oooooOoo....',
    '......oo......',
    '......o.......',
    '..............',
    '..............',
  ])
);

/** Frames of one thumbnail sprite, named `<name>0`, `<name>1`, ... */
function frames(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [name, list] of Object.entries(THUMBNAIL)) {
    list.forEach((rows, i) => {
      // Fire gets a dark outline so it stays the loudest thing on a light board.
      out[`${name}${i}`] = name === 'flame' ? outlined(rows) : rows;
    });
  }
  return out;
}

export const SPRITES: Readonly<Record<string, string[]>> = {
  ...frames(),
  // A pond on its own (the water tiles are in ...allWaterTiles below).
  pond0: waterRows(0),
  ripples0: rippleRows(0),
  ripples1: rippleRows(1),
  drops0: drops([
    [3, 3],
    [11, 6],
    [6, 10],
  ]),
  drops1: drops([
    [11, 2],
    [3, 7],
    [9, 11],
  ]),
  ripple0: ring(4, 's'),
  ripple1: ring(8, 's'),
  ripple2: ring(12, 't'),
  meteor0: METEOR,
  howTarget0: TARGET,
  howBlast0: BLAST,
  rain0: RAIN,
  bulldozer0: BULLDOZER,
  wind0: WIND,
  arrow0: ARROW,
  ...FX_SPRITES,
  ...DECOR_SPRITES,
  ...GROUND_TILES,
  ...allRoadTiles(),
  ...allWaterTiles(),
};

export type SpriteName = string;

/** Number of frames of an animated sprite (tree 3, flame 3, ruins 2, smoke 2). */
export function frameCount(name: string): number {
  let n = 0;
  while (`${name}${n}` in SPRITES) n++;
  return n;
}

/** One <path> per color, one run of pixels per row. */
export function spriteSvg(rows: readonly string[]): string {
  const paths = new Map<string, string>();
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const letter = row.charAt(x);
      let end = x;
      while (end < row.length && row.charAt(end) === letter) end++;
      const color = LETTERS[letter];
      if (color !== undefined) {
        paths.set(
          color,
          `${paths.get(color) ?? ''}M${x} ${y}h${end - x}v1h-${end - x}z`
        );
      }
      x = end;
    }
  });
  const body = [...paths]
    .map(([color, d]) => `<path fill="${color}" d="${d}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SPRITE_SIZE} ${SPRITE_SIZE}" shape-rendering="crispEdges">${body}</svg>`;
}

export function spriteUrl(name: SpriteName): string {
  const rows = SPRITES[name] ?? [];
  return `url("data:image/svg+xml,${encodeURIComponent(spriteSvg(rows))}")`;
}

/**
 * CSS custom properties `--spr-<name>` for every sprite, plus a class `spr-<name>` that
 * paints it as a background. Injected once at startup.
 */
export function spriteCss(): string {
  const names = Object.keys(SPRITES);
  const vars = names
    .map((name) => `--spr-${name}:${spriteUrl(name)};`)
    .join('');
  const classes = names
    .map((name) => `.spr-${name}{background-image:var(--spr-${name});}`)
    .join('');
  return `:root{${vars}}${classes}`;
}

export function injectSprites(doc: Document = document): void {
  if (doc.getElementById('sprites') !== null) return;
  const style = doc.createElement('style');
  style.id = 'sprites';
  style.textContent = spriteCss();
  doc.head.appendChild(style);
}
