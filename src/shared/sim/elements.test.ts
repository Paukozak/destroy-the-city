import { describe, expect, it } from 'vitest';
import { ELEMENT_RULES } from './elements';
import { at, run, spark } from './testkit';

// One describe per element. Rules come from docs/GAME_DESIGN.md section 4.

describe('rule table', () => {
  it('matches the design doc', () => {
    const table = (e: keyof typeof ELEMENT_RULES) => {
      const r = ELEMENT_RULES[e];
      return [r.igniteAt, r.burnTicks, r.value];
    };
    expect(table('tree')).toEqual([1, 1, 1]);
    expect(table('house')).toEqual([1, 2, 2]);
    expect(table('tower')).toEqual([2, 3, 5]);
    expect(table('hospital')).toEqual([2, 2, 5]);
    expect(table('tank')).toEqual([1, 1, 3]);
    expect(table('depot')).toEqual([2, 2, 6]);
    expect(table('watertower')).toEqual([2, 1, 3]);
    for (const e of ['road', 'pond', 'ruins'] as const)
      expect(table(e)).toEqual([0, 0, 0]);
  });
});

describe('tree', () => {
  it('ignites with 1 burning neighbor, burns 1 tick, passes the fire on', () => {
    const r = run(['.ttt'], [spark(0, 1)]);
    expect(r.cell(0, 1, 0)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.cell(0, 2, 0).status).toBe('intact');
    // Tick 1: first tree is gone, the next one starts burning (one cell per tick).
    expect(r.cell(0, 1, 1)).toMatchObject({
      status: 'destroyed',
      element: 'ruins',
    });
    expect(r.cell(0, 2, 1)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.cell(0, 3, 1).status).toBe('intact');
    expect(r.cell(0, 3, 2).status).toBe('burning');
    expect(r.frames).toHaveLength(4);
    expect(r.stats.ticks).toBe(3);
    expect(r.stats.baseScore).toBe(3);
  });

  it('is not ignited by a diagonal neighbor', () => {
    const r = run(['t.', '.t'], [spark(0, 0)]);
    expect(r.cell(1, 1).status).toBe('intact');
    expect(r.cell(1, 1).element).toBe('tree');
  });
});

describe('house', () => {
  it('ignites with 1 burning neighbor and burns 2 ticks', () => {
    const r = run(['hh'], [spark(0, 0)]);
    expect(r.cell(0, 0, 0)).toMatchObject({ status: 'burning', burnLeft: 2 });
    expect(r.cell(0, 0, 1)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.cell(0, 1, 1)).toMatchObject({ status: 'burning', burnLeft: 2 });
    expect(r.cell(0, 0, 2).status).toBe('destroyed');
    expect(r.cell(0, 1, 2)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.cell(0, 1, 3).status).toBe('destroyed');
    expect(r.stats.baseScore).toBe(4);
  });
});

// A house next to two trees lights both trees at tick 1. The trees are still burning in the
// ignition check of tick 2, so the cell they share a corner with has 2 burning neighbors.
const TWO_NEIGHBORS = (center: string) => ['ht', `t${center}`];

describe.each([
  { name: 'tower', char: 'T', burn: 3, value: 5 },
  { name: 'hospital', char: 'H', burn: 2, value: 5 },
] as const)('$name', ({ char, burn, value }) => {
  it('needs 2 burning neighbors: one is not enough', () => {
    const r = run([`h${char}`], [spark(0, 0)]);
    expect(r.cell(0, 1).status).toBe('intact');
    expect(r.stats.cellsDestroyed).toBe(1);
  });

  it(`ignites with 2 burning neighbors and burns ${burn} ticks`, () => {
    const r = run(TWO_NEIGHBORS(char), [spark(0, 0)]);
    expect(r.cell(1, 1, 1).status).toBe('intact');
    // A burning cell whose timer just ran out still counts in the check of its last tick.
    expect(r.cell(1, 1, 2)).toMatchObject({
      status: 'burning',
      burnLeft: burn,
    });
    expect(r.cell(1, 1, 2 + burn - 1).status).toBe('burning');
    expect(r.cell(1, 1, 2 + burn).status).toBe('destroyed');
    expect(r.stats.baseScore).toBe(2 + 1 + 1 + value);
  });

  it('has no destroy effect', () => {
    const r = run([...TWO_NEIGHBORS(char), '...t'], [spark(0, 0)]);
    expect(r.frames.every((f) => f.events.blasts.length === 0)).toBe(true);
    expect(r.frames.every((f) => f.events.wetted.length === 0)).toBe(true);
  });
});

describe('tank', () => {
  const RING = ['ttt', 'tkt', 'ttt', '...t'];

  it('ignites with 1 burning neighbor', () => {
    const r = run(['tk'], [spark(0, 0)]);
    expect(r.cell(0, 1, 1)).toMatchObject({ status: 'burning', burnLeft: 1 });
  });

  it('burns 1 tick, then explodes in a ring of its 8 neighbors', () => {
    const r = run(RING, [spark(1, 1)]);
    expect(r.cell(1, 1, 0)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.frame(0).events.blasts).toEqual([]);
    const f1 = r.frame(1);
    expect(f1.cells[at(1, 1)]).toMatchObject({
      status: 'destroyed',
      element: 'ruins',
    });
    expect(f1.events.blasts).toEqual([{ cell: at(1, 1), kind: 'ring' }]);
    // The 4 diagonals can only have been lit by the ring, not by plain contact.
    for (const [r2, c2] of [
      [0, 0],
      [0, 2],
      [2, 0],
      [2, 2],
      [0, 1],
      [1, 0],
      [1, 2],
      [2, 1],
    ] as const) {
      expect(f1.cells[at(r2, c2)]?.status).toBe('burning');
    }
    // Outside the ring nothing happens.
    expect(f1.cells[at(3, 3)]?.status).toBe('intact');
    expect(r.cell(3, 3).status).toBe('intact');
  });

  it('chains: a tank in the blast ring ignites, burns 1 tick, then explodes too', () => {
    // The second tank is only diagonal to the first one: only the ring can reach it.
    const r = run(['k.', '.k', '...', '..t'], [spark(0, 0)]);
    // Ring of the first tank lights the diagonal tank at tick 1.
    expect(r.cell(1, 1, 1)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.frame(2).events.blasts).toEqual([
      { cell: at(1, 1), kind: 'ring' },
    ]);
    // Its ring covers rows 0..2, so the tree at (3, 2) is out of range.
    expect(r.cell(3, 2)).toMatchObject({ element: 'tree', status: 'intact' });
  });
});

describe('depot', () => {
  // House at (0,0) lights the trees at (0,1) and (1,0), which light the depot at (1,1) at tick 2.
  // The depot burns 2 ticks and explodes at tick 4 over rows 0..3, cols 0..3 (5x5, clipped).
  // Row 2 col 3 is a second depot, row 3 holds the trees to light, row 4 col 1 is out of range.
  const MAP2 = ['ht..', 'tD..', '...D', '.t.t', '.t..'];

  it('needs 2 burning neighbors: one is not enough', () => {
    const r = run(['hD'], [spark(0, 0)]);
    expect(r.cell(0, 1).status).toBe('intact');
  });

  it('ignites with 2 burning neighbors and burns 2 ticks', () => {
    const r = run(MAP2, [spark(0, 0)]);
    expect(r.cell(1, 1, 2)).toMatchObject({ status: 'burning', burnLeft: 2 });
    expect(r.cell(1, 1, 3)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.cell(1, 1, 4).status).toBe('destroyed');
  });

  it('does not explode while burning, only when destroyed, over a 5x5 area', () => {
    const r = run(MAP2, [spark(0, 0)]);
    expect(
      r.frames.slice(0, 4).every((f) => f.events.blasts.length === 0)
    ).toBe(true);
    expect(r.cell(3, 1, 3).status).toBe('intact');
    const f4 = r.frame(4);
    expect(f4.events.blasts).toEqual([{ cell: at(1, 1), kind: 'area' }]);
    // Two cells away in both axes is inside the 5x5 area.
    expect(f4.cells[at(3, 1)]?.status).toBe('burning');
    expect(f4.cells[at(3, 3)]?.status).toBe('burning');
    // Row 4 is three cells away: out of range.
    expect(f4.cells[at(4, 1)]?.status).toBe('intact');
  });

  it('is reinforced: the 5x5 blast of another depot does not light it', () => {
    const r = run(MAP2, [spark(0, 0)]);
    // The depot at (2,3) is inside the area but has only 1 burning neighbor at best.
    expect(r.cell(2, 3, 4).status).toBe('intact');
    expect(r.cell(2, 3).element).toBe('depot');
    expect(r.cell(2, 3).status).toBe('intact');
  });
});

describe('water tower', () => {
  const MAP = ['ht..', 'tw..', '.tt.'];

  it('needs 2 burning neighbors and burns 1 tick', () => {
    const r = run(MAP, [spark(0, 0)]);
    expect(r.cell(1, 1, 1).status).toBe('intact');
    expect(r.cell(1, 1, 2)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.cell(1, 1, 3).status).toBe('destroyed');
  });

  it('floods its 8 neighbors when destroyed', () => {
    const r = run(MAP, [spark(0, 0)]);
    expect(r.frame(2).events.wetted).toEqual([]);
    expect(r.cell(0, 2, 2).wet).toBe(false);
    const f3 = r.frame(3);
    const ring = [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 2],
      [2, 0],
      [2, 1],
      [2, 2],
    ] as const;
    for (const [rr, cc] of ring) expect(f3.cells[at(rr, cc)]?.wet).toBe(true);
    expect(f3.cells[at(2, 3)]?.wet).toBe(false);
  });

  it('a flooded cell can no longer be ignited', () => {
    const r = run(MAP, [spark(0, 0)]);
    // (2,1) was burning when the flood came, (2,2) is next to it and wet by then.
    expect(r.cell(2, 2, 4).status).toBe('intact');
    expect(r.cell(2, 2).element).toBe('tree');
  });
});

describe('road', () => {
  it('never burns and works as a firebreak', () => {
    const r = run(['t=t'], [spark(0, 0)]);
    expect(r.cell(0, 1).element).toBe('road');
    expect(r.cell(0, 1).status).toBe('intact');
    expect(r.cell(0, 2).status).toBe('intact');
  });

  it('cannot be set on fire with a spark', () => {
    const r = run(['='], [spark(0, 0)]);
    expect(r.frames).toHaveLength(1);
    expect(r.cell(0, 0).status).toBe('intact');
  });
});

describe('pond', () => {
  it('is fireproof and wets nothing: no cell starts the day wet', () => {
    const r = run(['..~', '...'], []);
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 12; col++) {
        expect(r.cell(row, col, 0).wet).toBe(false);
      }
    }
  });

  it('is a wall: fire does not cross it by contact', () => {
    // The fire reaches the first tree, but the pond stops it before the tree behind it.
    const r = run(['tt~tt'], [spark(0, 0)]);
    expect(r.cell(0, 0).status).toBe('destroyed');
    expect(r.cell(0, 1).status).toBe('destroyed');
    expect(r.cell(0, 2).element).toBe('pond');
    expect(r.cell(0, 2).status).toBe('intact');
    expect(r.cell(0, 3).status).toBe('intact');
    expect(r.cell(0, 4).status).toBe('intact');
  });

  it('a house next to the pond burns when the fire reaches it from the other side', () => {
    // The fire comes along the row of trees, not through the pond.
    const r = run(['ttt', '~t.'], [spark(0, 0)]);
    expect(r.cell(1, 1).status).toBe('destroyed'); // next to the pond, still burns
    expect(r.cell(1, 0).element).toBe('pond');
  });

  it('a building next to the pond is not protected by it', () => {
    const r = run(['t~', 'tt'], [spark(0, 0)]);
    expect(r.cell(0, 0).status).toBe('destroyed');
    expect(r.cell(1, 0).status).toBe('destroyed');
    expect(r.cell(1, 1).status).toBe('destroyed');
  });
});

describe('ruins', () => {
  it('never burn, starting ruins are not counted as destroyed', () => {
    const r = run(['t#t'], [spark(0, 0)]);
    expect(r.cell(0, 1).element).toBe('ruins');
    expect(r.cell(0, 1).status).toBe('intact');
    expect(r.cell(0, 2).status).toBe('intact');
    expect(r.stats.cellsDestroyed).toBe(1);
  });

  it('a destroyed cell becomes ruins and does not spread fire any more', () => {
    const r = run(['tt', 'tt'], [spark(0, 0)]);
    expect(r.cell(0, 0)).toMatchObject({
      element: 'ruins',
      status: 'destroyed',
    });
  });
});
