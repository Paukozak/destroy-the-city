import { describe, expect, it } from 'vitest';
import { FX_SPRITES, fxKind, lampSide } from './lights';
import { hashCell } from './terrain';
import { LETTERS, SPRITES } from './sprites';

describe('city lights', () => {
  it('are small overlays in known colors, never orange (fire stays the loudest)', () => {
    for (const [name, rows] of Object.entries(FX_SPRITES)) {
      expect(SPRITES[name]).toBe(rows);
      for (const ch of rows.join('')) {
        if (ch === '.') continue;
        expect(ch in LETTERS).toBe(true);
        expect('ef'.includes(ch)).toBe(false); // the thumbnail oranges
      }
      // Small: a few pixels each, not a second sprite on top of the building.
      // (A lamp also draws its flat pool of light on the ground.)
      const limit = name.startsWith('fxLamp') ? 40 : 24;
      expect(rows.join('').replaceAll('.', '').length).toBeLessThanOrEqual(
        limit
      );
    }
  });

  it('only buildings have them: not trees, roads, ground or ruins', () => {
    for (const e of [
      'house',
      'tower',
      'hospital',
      'tank',
      'depot',
      'watertower',
    ]) {
      expect(fxKind(e)).toBe(e);
    }
    for (const e of ['tree', 'road', 'empty', 'pond', 'ruins']) {
      expect(fxKind(e)).toBeNull();
    }
  });

  it('puts a lamp only beside a road, on about one floor cell in five', () => {
    expect(lampSide(0, false, false)).toBeNull();
    expect(lampSide(5, true, false)).toBe('e');
    expect(lampSide(5, false, true)).toBe('w');
    expect(lampSide(1, true, true)).toBeNull();
    let lamps = 0;
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 12; c++) {
        if (lampSide(hashCell(r, c), true, false) !== null) lamps++;
      }
    }
    expect(lamps).toBeGreaterThan(12);
    expect(lamps).toBeLessThan(50);
  });
});
