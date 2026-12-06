import { describe, expect, it } from 'vitest';
import { MAX_COMPACT_WINDOW, SIDE_WIDTH, pickCell, planLayout } from './layout';

describe('pickCell', () => {
  it('scales sprites by a whole number of device pixels when it can', () => {
    for (const [available, dpr] of [
      [337, 3],
      [337, 2],
      [337, 1.25],
      [320, 3],
    ] as const) {
      const cell = pickCell(available, dpr);
      const devicePerSpritePixel = (cell * dpr) / 16;
      expect(
        Number.isInteger(Math.round(devicePerSpritePixel * 1e6) / 1e6)
      ).toBe(true);
      expect(cell * 12).toBeLessThanOrEqual(available + 1e-9);
      expect(cell).toBeGreaterThanOrEqual(22);
    }
  });

  it('picks 26.67 px at 3x and 24 px at 2x on a 375 px phone', () => {
    expect(pickCell(337, 3)).toBeCloseTo(80 / 3, 5);
    expect(pickCell(337, 2)).toBe(24);
  });

  it('falls back to 28 px when no whole scale fits (a 1x screen)', () => {
    expect(pickCell(337, 1)).toBe(28);
  });

  it('always fits the width, even on a very narrow screen', () => {
    expect(pickCell(200, 1) * 12).toBeLessThanOrEqual(200);
  });
});

describe('planLayout', () => {
  const plan = (width: number, height: number, dpr = 1) =>
    planLayout({ width, height, dpr });

  it('uses one column on phones, in portrait and in landscape', () => {
    expect(plan(375, 812, 3).wide).toBe(false);
    expect(plan(430, 932, 3).wide).toBe(false);
    expect(plan(812, 375, 3).wide).toBe(false); // phone on its side: too short
  });

  it('uses one column on a tablet held upright', () => {
    expect(plan(768, 1024, 2).wide).toBe(false);
    expect(plan(820, 1180, 2).wide).toBe(false);
  });

  it('uses two columns on a desktop, laptop or tablet on its side', () => {
    expect(plan(1920, 1080).wide).toBe(true);
    expect(plan(1366, 768).wide).toBe(true);
    expect(plan(1280, 720).wide).toBe(true);
    expect(plan(1024, 768, 2).wide).toBe(true);
  });

  it('keeps the phone cell exactly as before', () => {
    expect(plan(375, 812, 2).cell).toBe(24);
    expect(plan(375, 812, 3).cell).toBeCloseTo(80 / 3, 5);
    expect(plan(375, 812, 1).cell).toBe(28);
  });

  it('makes the board much bigger on a desktop', () => {
    expect(plan(1920, 1080).cell).toBeGreaterThan(plan(375, 812, 1).cell * 1.5);
    expect(plan(1920, 1080).cell).toBe(64);
  });

  it('fits the board and the side panel in the window, whatever the screen', () => {
    for (const [width, height, dpr] of [
      [1920, 1080, 1],
      [1366, 768, 1],
      [1280, 720, 1],
      [1280, 720, 2],
      [1024, 768, 2],
      [1440, 900, 2],
      [800, 600, 1],
    ] as const) {
      const { wide, cell } = plan(width, height, dpr);
      expect(wide).toBe(true);
      // 16 + 6 + board (12 cells + 16 padding) + side panel
      expect(16 + 6 + 12 * cell + 16 + SIDE_WIDTH).toBeLessThanOrEqual(width);
      // and the height: padding, border, title bar, board
      expect(16 + 6 + 40 + 16 + 12 * cell).toBeLessThanOrEqual(height);
    }
  });

  it('scales sprites by a whole number of device pixels on a desktop too', () => {
    for (const dpr of [1, 1.25, 2, 3]) {
      const { cell } = plan(1600, 900, dpr);
      const per = (cell * dpr) / 16;
      expect(Math.abs(per - Math.round(per))).toBeLessThan(1e-6);
    }
  });

  it('never makes the one-column window wider than its maximum', () => {
    const { cell } = plan(700, 1200, 1);
    expect(12 * cell + 22).toBeLessThanOrEqual(MAX_COMPACT_WINDOW);
  });
});
