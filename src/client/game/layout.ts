// Picks the size of a board cell so the 16x16 sprites are scaled by a WHOLE number of
// device pixels. A sprite pixel then always covers the same number of screen pixels, so
// nothing looks uneven or blurry. 16 does not divide 28 (1.75x), so 28 CSS px is only the
// fallback for screens where no whole-number scale fits.

import { SPRITE_SIZE } from './thumbnail-sprites';

/** Smallest cell, in CSS px, that is still comfortable to tap. */
export const MIN_CELL = 22;
export const MAX_CELL = 32;
export const FALLBACK_CELL = 28;

/**
 * @param available width in CSS px that the 12 columns may use (or the height, if smaller)
 * @param dpr device pixels per CSS pixel
 * @returns cell size in CSS px
 */
export function pickCell(
  available: number,
  dpr: number,
  columns = 12,
  maxCell = MAX_CELL
): number {
  const ratio = dpr > 0 ? dpr : 1;
  const max = Math.min(maxCell, available / columns);
  for (
    let scale = Math.floor((max * ratio) / SPRITE_SIZE);
    scale >= 1;
    scale--
  ) {
    const cell = (SPRITE_SIZE * scale) / ratio;
    if (cell >= MIN_CELL) return cell;
    break; // a smaller scale only gets smaller
  }
  // No whole-number scale gives a comfortable cell: scale a little unevenly instead.
  return Math.max(SPRITE_SIZE, Math.min(FALLBACK_CELL, Math.floor(max)));
}

// ---- Screen layout ---------------------------------------------------------------------
//
// Two layouts. On a phone (or any narrow or portrait screen) everything is one column, as
// before. On a wide, landscape screen (desktop, laptop, tablet on its side) the board goes on
// the left, as big as the height allows, and mission, hint, tools and buttons sit in a panel
// on the right. The numbers below mirror game.css (padding, border, title bar, side panel).

/** Width of the right-hand panel in the wide layout. Keep in sync with `--side` in game.css. */
export const SIDE_WIDTH = 400;
/** The wide layout needs at least this much room; below it, one column. */
export const WIDE_MIN_WIDTH = 800;
export const WIDE_MIN_HEIGHT = 560;
const GAME_PAD = 16; // .game padding, both sides
const FRAME = 6; // .window border, both sides
const BOARD_PAD = 16; // .board-wrap padding, both sides
const TITLE_BAR = 40;
/** The one-column window never gets wider than this (keep in sync with .window in game.css). */
export const MAX_COMPACT_WINDOW = 560;
export const COMPACT_MAX_CELL = 48;
export const WIDE_MAX_CELL = 64;

export interface Viewport {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
}

export interface LayoutPlan {
  /** True for the two-column desktop layout. */
  readonly wide: boolean;
  /** Board cell size in CSS px. */
  readonly cell: number;
}

/** Which layout to use for a screen, and how big the board cells are in it. */
export function planLayout({ width, height, dpr }: Viewport): LayoutPlan {
  const wide =
    width >= WIDE_MIN_WIDTH &&
    height >= WIDE_MIN_HEIGHT &&
    width >= height * 1.1;
  if (!wide) {
    const window = Math.min(width - GAME_PAD, MAX_COMPACT_WINDOW);
    return {
      wide: false,
      cell: pickCell(window - FRAME - BOARD_PAD, dpr, 12, COMPACT_MAX_CELL),
    };
  }
  const byWidth = width - GAME_PAD - FRAME - BOARD_PAD - SIDE_WIDTH;
  const byHeight = height - GAME_PAD - FRAME - TITLE_BAR - BOARD_PAD;
  return {
    wide: true,
    cell: pickCell(Math.min(byWidth, byHeight), dpr, 12, WIDE_MAX_CELL),
  };
}
