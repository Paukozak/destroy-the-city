import { describe, expect, it } from 'vitest';
import { DAYS, DAY_IDS } from '../../shared/days';
import { parseMap } from '../../shared/sim';
import {
  ANIMATED_PROPS,
  DECOR_SPRITES,
  PROP_NAMES,
  PROP_SPRITES,
  ROOF_SPRITES,
} from './decor';
import { LOT_NAMES, describeLot, layoutKey, planLots } from './lots';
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

  it('are coherent: touching empty cells share a kind, except for the traffic light spot', () => {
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

  it('use only tiles and props that exist as sprites', () => {
    for (const id of DAY_IDS) {
      for (const lot of planLots(layoutOf(id))) {
        if (!lot) continue;
        expect(SPRITES[lot.tile], lot.tile).toBeDefined();
        if (lot.prop === null) continue;
        const name = ANIMATED_PROPS.includes(lot.prop)
          ? `${lot.prop}0`
          : lot.prop;
        expect(SPRITES[name], name).toBeDefined();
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

  it('keep props small: at most 70% of the lot cells have one', () => {
    for (const id of DAY_IDS) {
      const lots = planLots(layoutOf(id)).filter((l) => l !== null);
      const withProp = lots.filter((l) => l.prop !== null).length;
      expect(withProp / lots.length, id).toBeLessThanOrEqual(0.7);
    }
  });

  it('put at most 4 traffic lights, each beside a junction', () => {
    for (const id of DAY_IDS) {
      const layout = layoutOf(id);
      const lots = planLots(layout);
      const lights = lots.flatMap((l, i) =>
        l?.prop === 'propLight' ? [{ l, i }] : []
      );
      expect(lights.length, id).toBeLessThanOrEqual(4);
      for (const { l, i } of lights) {
        expect(l.corner).toBeDefined();
        const r = Math.floor(i / SIZE);
        const c = i % SIZE;
        const road = (rr: number, cc: number) =>
          layout.charAt(rr * SIZE + cc) === '=';
        const diagonal = [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ].some(([dr, dc]) => road(r + (dr ?? 0), c + (dc ?? 0)));
        expect(diagonal).toBe(true);
      }
    }
  });

  it('say a lot cannot burn', () => {
    for (const kind of Object.keys(LOT_NAMES) as LotKind[]) {
      expect(describeLot(kind)).toBe(`${LOT_NAMES[kind]}. It cannot burn.`);
    }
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

  it('keeps props small: a handful of pixels, never a second building', () => {
    for (const [name, rows] of Object.entries(PROP_SPRITES)) {
      const pixels = rows.join('').replaceAll('.', '').length;
      expect(pixels, name).toBeLessThanOrEqual(120);
    }
  });

  it('draws every animated prop with consecutive frames', () => {
    for (const name of ANIMATED_PROPS) {
      expect(SPRITES[`${name}0`]).toBeDefined();
      expect(SPRITES[`${name}1`]).toBeDefined();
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

  it('only keeps props that can be told apart: every prop has a plain name', () => {
    const names = new Set(
      Object.keys(PROP_SPRITES).map((n) => n.replace(/[0-9]$/, ''))
    );
    for (const name of names) expect(PROP_NAMES[name], name).toBeDefined();
    expect(names.has('propCones')).toBe(false);
    expect(names.has('propCrates')).toBe(false);
  });
});

describe('tap text', () => {
  it('names what it is, without the word decoration', () => {
    expect(describeLot('plaza', 'propBikes')).toBe(
      'BIKE RACK. It cannot burn.'
    );
    expect(describeLot('plaza', 'propParked2')).toBe(
      'PARKED CARS. It cannot burn.'
    );
    expect(describeLot('park')).toBe('PARK. It cannot burn.');
  });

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
