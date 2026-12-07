import { describe, expect, it } from 'vitest';
import { DAYS, DAY_IDS } from '../../shared/days';
import { parseMap } from '../../shared/sim';
import { DECOR_SPRITES, LOT_TILES, ROOF_SPRITES } from './decor';
import { GROUND_TEXT, describeLot, layoutKey, planLots } from './lots';
import type { LotKind } from './lots';
import { SPRITES } from './sprites';

/** The layout string of a catalog day (see layoutKey). */
function layoutOf(id: string): string {
  const day = DAYS[id];
  if (day === undefined) throw new Error(`missing day ${id}`);
  const parsed = parseMap(day.map);
  if (!('elements' in parsed)) throw new Error('bad map');
  return layoutKey(parsed.elements.map((element) => ({ element })));
}

const SIZE = 12;

describe('lots', () => {
  it('are decided by the layout alone: same layout, same lots', () => {
    for (const id of DAY_IDS) {
      expect(planLots(layoutOf(id))).toEqual(planLots(layoutOf(id)));
    }
  });

  it('exist only on empty cells, never on elements, roads or water', () => {
    for (const id of DAY_IDS) {
      const layout = layoutOf(id);
      const lots = planLots(layout);
      lots.forEach((lot, i) => {
        expect(lot !== null, `${id} cell ${i}`).toBe(layout.charAt(i) === '.');
      });
    }
  });

  it('are coherent: touching empty cells share a kind', () => {
    for (const id of DAY_IDS) {
      const layout = layoutOf(id);
      const lots = planLots(layout);
      for (let i = 0; i < SIZE * SIZE; i++) {
        const here = lots[i];
        if (!here) continue;
        for (const j of [i + 1, i + SIZE]) {
          const there = lots[j];
          if (!there) continue;
          if (j === i + 1 && i % SIZE === SIZE - 1) continue; // next row, not a neighbor
          expect(there.kind, `${id} ${i}/${j}`).toBe(here.kind);
        }
      }
    }
  });

  it('use only tiles that exist as sprites, and nothing else: a lot is a flat floor', () => {
    for (const id of DAY_IDS) {
      for (const lot of planLots(layoutOf(id))) {
        if (!lot) continue;
        expect(SPRITES[lot.tile], lot.tile).toBeDefined();
        expect(Object.keys(lot).sort()).toEqual(['kind', 'tile']);
      }
    }
  });

  it('give every map a mix of lot kinds, so it does not read as one flat floor', () => {
    for (const id of DAY_IDS) {
      const kinds = new Set<LotKind>();
      for (const lot of planLots(layoutOf(id))) if (lot) kinds.add(lot.kind);
      expect(kinds.size, id).toBeGreaterThanOrEqual(3);
    }
  });

  it('vary the floor with cracks, stains and patches, but mostly keep the base tile', () => {
    for (const id of DAY_IDS) {
      const lots = planLots(layoutOf(id)).filter((l) => l !== null);
      const tiles = new Set(lots.map((l) => l.tile));
      expect(tiles.size, id).toBeGreaterThanOrEqual(4);
      // No single tile is more than 70% of the floor: no long uniform runs.
      const counts = new Map<string, number>();
      for (const l of lots) counts.set(l.tile, (counts.get(l.tile) ?? 0) + 1);
      for (const [tile, n] of counts) {
        expect(n / lots.length, `${id} ${tile}`).toBeLessThanOrEqual(0.7);
      }
    }
  });

  it('say a lot is decoration that cannot burn', () => {
    expect(GROUND_TEXT).toBe('GROUND: DECORATION. IT CANNOT BURN.');
    expect(describeLot()).toBe(GROUND_TEXT);
  });

  it('layoutKey ignores what is built on a cell, so burning never changes the lots', () => {
    expect(
      layoutKey([
        { element: 'empty' },
        { element: 'house' },
        { element: 'ruins' },
        { element: 'road' },
        { element: 'pond' },
        { element: 'tree' },
      ])
    ).toBe('.xx=~x');
  });
});

describe('decoration art', () => {
  it('never uses the oranges, so fire stays the loudest thing, and has no bright red', () => {
    for (const [name, rows] of Object.entries(DECOR_SPRITES)) {
      for (const ch of rows.join('')) {
        expect('ef'.includes(ch), `${name} uses ${ch}`).toBe(false);
      }
    }
  });

  it('draws no cross: no rooftop detail or smoke has a plus-shaped spot (arms with empty corners)', () => {
    for (const [name, rows] of Object.entries(ROOF_SPRITES)) {
      const on = (x: number, y: number) => (rows[y]?.charAt(x) ?? '.') !== '.';
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const plus =
            on(x, y) &&
            on(x - 1, y) &&
            on(x + 1, y) &&
            on(x, y - 1) &&
            on(x, y + 1) &&
            !on(x - 1, y - 1) &&
            !on(x + 1, y - 1) &&
            !on(x - 1, y + 1) &&
            !on(x + 1, y + 1);
          expect(plus, `${name} at ${x},${y}`).toBe(false);
        }
      }
    }
  });

  it('has no standing props: no bench, stall, flag, fountain, parked car, light, rooftop gadget', () => {
    const banned =
      /bench|planter|bus|dumpster|bike|stall|fountain|flag|light|parked|dish|box|awning/i;
    for (const name of Object.keys(SPRITES)) {
      if (!name.startsWith('prop') && !name.startsWith('roof')) continue;
      expect(name === 'roofChimney', name).toBe(true);
    }
    for (const name of Object.keys(DECOR_SPRITES)) {
      if (name === 'roofChimney' || name === 'puffHouse') continue;
      expect(name in LOT_TILES, name).toBe(true);
      expect(banned.test(name), name).toBe(false);
    }
  });

  it('floor tiles are full tiles, with only a few marks (cracks, stains, patches)', () => {
    for (const [name, rows] of Object.entries(LOT_TILES)) {
      expect(rows.join('').includes('.'), name).toBe(false);
    }
  });

  it('keeps the chimney the only rooftop detail', () => {
    expect(Object.keys(ROOF_SPRITES).sort()).toEqual([
      'puffHouse',
      'roofChimney',
    ]);
  });
});

describe('tap text', () => {
  it('has no fenced lot kinds and no fence pieces', () => {
    for (const name of Object.keys(SPRITES)) {
      expect(/^(fence|court|gravel)/.test(name), name).toBe(false);
    }
    for (const id of DAY_IDS) {
      for (const lot of planLots(layoutOf(id))) {
        expect(Object.keys(lot ?? {})).not.toContain('fences');
      }
    }
  });
});
