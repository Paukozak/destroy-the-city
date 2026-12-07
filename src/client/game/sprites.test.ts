import { describe, expect, it } from 'vitest';
import {
  GROUND_COLORS,
  LETTERS,
  PALETTE,
  SPRITES,
  SPRITE_SIZE,
  WET_TINT,
  frameCount,
  spriteCss,
  spriteSvg,
} from './sprites';
import { SPRITE_PALETTE, SPRITES as THUMBNAIL } from './thumbnail-sprites';

const NAMES = Object.keys(SPRITES);

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('sprites', () => {
  it('keeps the 6 UI palette colors exact', () => {
    expect(PALETTE).toEqual({
      navyDark: '#120C33',
      navy: '#1B1446',
      purple: '#3C2A8F',
      orange: '#F47B2A',
      teal: '#5ED4C6',
      cream: '#F1E3C2',
    });
  });

  it('draws only with the thumbnail palette plus the floor colors', () => {
    expect(Object.values(LETTERS).sort()).toEqual(
      [
        ...Object.values(SPRITE_PALETTE),
        ...Object.values(GROUND_COLORS).filter((c) => c !== GROUND_COLORS.pave),
        GROUND_COLORS.pave,
      ].sort()
    );
  });

  it('keeps the floor muted: lower contrast than the elements and the fire', () => {
    const base = lum(GROUND_COLORS.pave);
    // Specks, joints, grass patches and the wet tint stay within a small step of the base.
    for (const c of [
      GROUND_COLORS.paveDark,
      GROUND_COLORS.patch,
      GROUND_COLORS.patchDark,
      WET_TINT,
    ]) {
      expect(Math.abs(base - lum(c))).toBeLessThan(30);
    }
    // Fire (orange and yellow) is far more saturated and far brighter than the floor.
    const sat = (hex: string) => {
      const ch = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
      return Math.max(...ch) - Math.min(...ch);
    };
    for (const c of [
      GROUND_COLORS.pave,
      GROUND_COLORS.paveDark,
      GROUND_COLORS.patch,
      GROUND_COLORS.patchDark,
      WET_TINT,
    ]) {
      expect(sat(c)).toBeLessThan(80);
    }
    for (const letter of ['e', 'o']) {
      const fire = SPRITE_PALETTE[letter] ?? '#000000';
      expect(sat(fire)).toBeGreaterThan(150);
      expect(lum(fire) - base).toBeGreaterThan(100);
    }
  });

  it('keeps the city lots dark and cool: nothing on the floor rivals an element', () => {
    const base = lum(GROUND_COLORS.pave);
    for (const c of [
      GROUND_COLORS.plaza,
      GROUND_COLORS.asphalt,
      GROUND_COLORS.lotLine,
      GROUND_COLORS.grass,
      GROUND_COLORS.grassTuft,
    ]) {
      const [r, g, b] = [1, 3, 5].map((i) =>
        parseInt(c.slice(i, i + 2), 16)
      ) as [number, number, number];
      expect(lum(c)).toBeLessThan(60);
      expect(Math.abs(lum(c) - base)).toBeLessThan(45);
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(80);
      expect(b).toBeGreaterThanOrEqual(Math.max(r, g));
    }
  });

  it('is a night city: the floor is dark, like the thumbnail sky', () => {
    expect(GROUND_COLORS.pave).toBe(PALETTE.navyDark);
    for (const c of [
      GROUND_COLORS.pave,
      GROUND_COLORS.paveDark,
      GROUND_COLORS.patch,
      GROUND_COLORS.patchDark,
      WET_TINT,
    ]) {
      expect(lum(c)).toBeLessThan(60);
      // Blue is never the weakest channel: a cool night, not a muddy brown.
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      expect(b).toBeGreaterThanOrEqual(Math.max(r ?? 0, g ?? 0));
    }
  });

  it('keeps every sprite readable on the dark floor', () => {
    // Trees, houses, tanks and the rest are far brighter than the floor.
    const floor = lum(GROUND_COLORS.pave);
    for (const letter of ['a', 'e', 'g', 'i', 'o', 's']) {
      expect(lum(SPRITE_PALETTE[letter] ?? '#000000') - floor).toBeGreaterThan(
        40
      );
    }
  });

  it.each(NAMES)('%s is a 16x16 grid of known letters', (name) => {
    const rows = SPRITES[name] ?? [];
    expect(rows).toHaveLength(SPRITE_SIZE);
    for (const row of rows) {
      expect(row).toHaveLength(SPRITE_SIZE);
      for (const ch of row) {
        expect(ch === '.' || ch in LETTERS).toBe(true);
      }
    }
  });

  it.each(NAMES)('%s is not empty', (name) => {
    expect(
      (SPRITES[name] ?? []).join('').replaceAll('.', '').length
    ).toBeGreaterThanOrEqual(
      name.startsWith('fx') ||
        name.startsWith('roof') ||
        name.startsWith('puff')
        ? 2
        : 6
    ); // drops, ripples, lights and rooftop details are tiny on purpose
  });

  it('has every frame of every thumbnail sprite', () => {
    for (const [name, list] of Object.entries(THUMBNAIL)) {
      expect(frameCount(name)).toBe(list.length);
    }
    expect(frameCount('tree')).toBe(3);
    expect(frameCount('flame')).toBe(3);
    expect(frameCount('ruins')).toBe(2);
    expect(frameCount('smoke')).toBe(2);
  });

  it('has the sprites the board asks for', () => {
    for (const name of [
      'house0',
      'tower0',
      'hospital0',
      'tank0',
      'depot0',
      'waterTower0',
      'pond0',
      'carTeal0',
      'carPurple0',
      'arrow0',
    ]) {
      expect(NAMES).toContain(name);
    }
  });

  it('gives fire a dark outline so it stays readable on a light board', () => {
    const flame = (SPRITES.flame0 ?? []).join('');
    expect(flame).toContain('q');
    expect(flame).toContain('e');
  });

  it('has one road tile for each of the 16 neighbour combinations', () => {
    for (let mask = 0; mask < 16; mask++) {
      expect(NAMES).toContain(`road${mask}_0`);
    }
  });

  it('renders SVG with only known colors', () => {
    const allowed = new Set(Object.values(LETTERS));
    for (const name of NAMES) {
      const colors = [
        ...spriteSvg(SPRITES[name] ?? []).matchAll(/fill="(#[0-9A-Fa-f]{6})"/g),
      ].map((m) => m[1]);
      for (const color of colors) expect(allowed.has(color ?? '')).toBe(true);
    }
  });

  it('css defines a variable and a class for every sprite', () => {
    const css = spriteCss();
    for (const name of NAMES) {
      expect(css).toContain(`--spr-${name}:`);
      expect(css).toContain(`.spr-${name}{`);
    }
  });

  it('draws water with the water tower blue and a darker shore', () => {
    const pond = (SPRITES.pond0 ?? []).join('');
    const count = (ch: string) => [...pond].filter((c) => c === ch).length;
    expect(SPRITE_PALETTE.s).toBe('#3A7BD5'); // the water tower's blue
    expect(count('s')).toBeGreaterThan(150); // mostly water
    expect(count('u')).toBeGreaterThan(40); // the shore line all around
    expect([...pond].every((c) => '.su'.includes(c))).toBe(true);
  });

  it('has two ripple layers of lighter dashes', () => {
    for (const name of ['ripples0', 'ripples1']) {
      const rows = (SPRITES[name] ?? []).join('');
      expect(rows.replaceAll('.', '')).toMatch(/^t{4,8}$/);
    }
    expect(SPRITES.ripples0).not.toEqual(SPRITES.ripples1);
  });

  it('wet ground is a subtle blue tint, far from any element in contrast', () => {
    const channels = (hex: string) =>
      [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [
        number,
        number,
        number,
      ];
    const [r, g, b] = channels(WET_TINT);
    expect(b).toBeGreaterThan(Math.max(r, g)); // bluer than the pavement
    expect(b).toBeGreaterThan(channels(GROUND_COLORS.pave)[2] - 1);
    expect(Math.abs(lum(WET_TINT) - lum(GROUND_COLORS.pave))).toBeLessThan(30);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(70); // fire is above 150
  });

  it('wet droplets are 3 tiny drops, in two layouts', () => {
    for (const name of ['drops0', 'drops1']) {
      const rows = SPRITES[name] ?? [];
      const light = rows.join('').split('t').length - 1;
      const blue = rows.join('').split('s').length - 1;
      expect(light).toBe(3);
      expect(blue).toBe(3);
    }
    expect(SPRITES.drops0).not.toEqual(SPRITES.drops1);
  });

  it('the ripple grows over three frames', () => {
    const size = (name: string) =>
      (SPRITES[name] ?? []).join('').replaceAll('.', '').length;
    expect(size('ripple0')).toBeGreaterThan(0);
    expect(size('ripple1')).toBeGreaterThan(size('ripple0'));
    expect(size('ripple2')).toBeGreaterThan(size('ripple1'));
  });
});
