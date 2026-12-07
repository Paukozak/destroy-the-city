import { describe, expect, it } from 'vitest';
import { SPRITE_PALETTE } from './thumbnail-sprites';
import {
  FLAMES,
  GROUND_Y,
  SCENE_H,
  SCENE_W,
  SMOKES,
  buildScene,
  flameFrames,
  scenePaths,
  smokeFrames,
} from './splash-scene';

describe('splash scene', () => {
  const rows = buildScene();

  it('has the right size and only palette letters', () => {
    expect(rows).toHaveLength(SCENE_H);
    for (const row of rows) {
      expect(row).toHaveLength(SCENE_W);
      for (const ch of row) {
        expect(ch === '.' || ch in SPRITE_PALETTE, ch).toBe(true);
      }
    }
  });

  it('is deterministic (no randomness)', () => {
    expect(buildScene()).toEqual(rows);
  });

  it('puts a road under the skyline: teal curb, then purple with yellow dashes', () => {
    expect(rows[GROUND_Y]?.split('').every((c) => c === 'i')).toBe(true);
    const road = rows.slice(GROUND_Y + 1).join('');
    expect(new Set(road)).toEqual(new Set(['j', 'o']));
  });

  it('has a tall tower: one column rises well above the houses', () => {
    const top = (x: number) => rows.findIndex((r) => r[x] !== '.');
    const heights = Array.from(
      { length: SCENE_W },
      (_, x) => GROUND_Y - top(x)
    );
    expect(Math.max(...heights)).toBeGreaterThan(40);
  });

  it('draws one dark outline around the silhouette, with no other dark letter', () => {
    // 'q' is only used by the outline (the sprites do not use it), so it never fills an area.
    const q = rows.join('').split('q').length - 1;
    expect(q).toBeGreaterThan(0);
    for (let y = 1; y < SCENE_H - 1; y++) {
      for (let x = 1; x < SCENE_W - 1; x++) {
        if (rows[y]?.[x] !== 'q') continue;
        const near = [
          rows[y - 1]?.[x],
          rows[y + 1]?.[x],
          rows[y]?.[x - 1],
          rows[y]?.[x + 1],
        ];
        expect(
          near.some((c) => c !== 'q' && c !== '.'),
          `${x},${y}`
        ).toBe(true);
      }
    }
  });

  it('keeps flames and smoke on the canvas, with frames to animate', () => {
    expect(flameFrames().length).toBeGreaterThanOrEqual(2);
    expect(smokeFrames().length).toBeGreaterThanOrEqual(2);
    for (const s of [...FLAMES, ...SMOKES]) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x + 16).toBeLessThanOrEqual(SCENE_W);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y + 16).toBeLessThanOrEqual(GROUND_Y + 1);
    }
  });

  it('turns rows into one path per color, using the palette', () => {
    const paths = scenePaths(rows);
    expect(paths.length).toBeGreaterThan(5);
    for (const p of paths) {
      expect(Object.values(SPRITE_PALETTE)).toContain(p.color);
    }
  });
});
