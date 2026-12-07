import { describe, expect, it } from 'vitest';
import { simulate } from './simulate';
import { at, dayOf, meteor, rain, run, spark } from './testkit';
import { MAX_TICKS } from './types';

// The rule decisions listed in CLAUDE.md and docs/GAME_DESIGN.md, one test group each.

describe('only explosives that are DESTROYED detonate', () => {
  it('a burning tank does not explode until its timer ends', () => {
    const r = run(['ttt', 'tkt', 'ttt'], [spark(1, 1)]);
    expect(r.frame(0).events.blasts).toEqual([]);
    expect(r.cell(0, 0, 0).status).toBe('intact');
    expect(r.frame(1).events.blasts).toHaveLength(1);
  });

  it('a burning depot does not explode until its timer ends', () => {
    const r = run(['D.t', '...', '..t'], [spark(0, 0)]);
    // Depot burns 2 ticks: frames 0 and 1 are burning, it is destroyed in frame 2.
    expect(r.frame(0).events.blasts).toEqual([]);
    expect(r.frame(1).events.blasts).toEqual([]);
    expect(r.cell(0, 0, 1).status).toBe('burning');
    expect(r.cell(2, 2, 1).status).toBe('intact');
    expect(r.frame(2).events.blasts).toEqual([
      { cell: at(0, 0), kind: 'area' },
    ]);
    expect(r.cell(2, 2, 2).status).toBe('burning');
  });

  it('a depot next to a tank blast survives and does not go off', () => {
    // Depot touches the tank (1 burning neighbor) and sits in its ring. Neither ignites it.
    const r = run(['kD.', '.D.', '..t'], [spark(0, 0)]);
    expect(r.cell(0, 1)).toMatchObject({ element: 'depot', status: 'intact' });
    expect(r.cell(1, 1)).toMatchObject({ element: 'depot', status: 'intact' });
    expect(r.cell(2, 2).status).toBe('intact');
    expect(r.frames.flatMap((f) => f.events.blasts)).toEqual([
      { cell: at(0, 0), kind: 'ring' },
    ]);
    expect(r.stats.destroyedByElement.depot).toBeUndefined();
  });

  it('a tank in the blast ring of another tank does ignite, burn 1 tick, then explode', () => {
    const r = run(['k..', '.k.', '...'], [spark(0, 0)]);
    expect(r.cell(1, 1, 1)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.frame(1).events.blasts).toEqual([
      { cell: at(0, 0), kind: 'ring' },
    ]);
    expect(r.frame(2).events.blasts).toEqual([
      { cell: at(1, 1), kind: 'ring' },
    ]);
  });
});

describe('an explosion does not ignite wet cells', () => {
  it('tank ring skips wet cells but lights dry ones', () => {
    // Rain wets cols 2..4 of rows 0..1, which holds the tree at (0,2). The tank is at (1,1).
    const r = run(['tkt', 't.t'], [rain(0, 3), spark(0, 1)]);
    // Spark hits (0,1), a tank (dry). Its ring covers (0,0),(0,2),(1,0),(1,1),(1,2).
    expect(r.frame(1).events.blasts).toEqual([
      { cell: at(0, 1), kind: 'ring' },
    ]);
    expect(r.cell(0, 2)).toMatchObject({
      element: 'tree',
      status: 'intact',
      wet: true,
    });
    expect(r.cell(0, 0).status).toBe('destroyed');
    expect(r.cell(1, 0).status).toBe('destroyed');
  });

  it('depot area skips wet cells', () => {
    const r = run(['D.t.t', '.....'], [rain(0, 4), spark(0, 0)]);
    // Depot burns 2 ticks (frames 0, 1) and explodes at tick 2. Rain wets cols 3..5.
    expect(r.cell(0, 2, 2).status).toBe('burning');
    expect(r.cell(0, 4)).toMatchObject({
      element: 'tree',
      status: 'intact',
      wet: true,
    });
  });
});

describe('wetness lasts the whole day and only blocks ignition', () => {
  // House (0,0) lights the trees (0,1) and (1,0). Their shared corner is a water tower (1,1),
  // lit at tick 2, destroyed at tick 3, when it floods its 8 neighbors.
  // The tree at (2,1) touches the burning water tower, so it ignites in step 2 of tick 3,
  // BEFORE the flood of the same tick wets it.
  const MAP = ['ht..', 'tw..', '.tt.'];

  it('a cell ignited this tick keeps burning even if a flood wets it later in the same tick', () => {
    const r = run(MAP, [spark(0, 0)]);
    expect(r.cell(2, 1, 2)).toMatchObject({ status: 'intact', wet: false });
    const f3 = r.frame(3);
    expect(f3.events.ignited).toContain(at(2, 1));
    expect(f3.events.wetted).toContain(at(2, 1));
    expect(f3.cells[at(2, 1)]).toMatchObject({
      status: 'burning',
      wet: true,
      burnLeft: 1,
    });
    // It is not extinguished: it burns out and is destroyed in the next tick.
    expect(r.cell(2, 1, 4)).toMatchObject({ status: 'destroyed', wet: true });
  });

  it('a burning cell that gets wet by a flood is destroyed on schedule', () => {
    const r = run(MAP, [spark(0, 0)]);
    expect(r.stats.destroyedByElement.tree).toBe(3);
  });

  it('wet cells stay wet until the end', () => {
    const r = run(MAP, [spark(0, 0)]);
    expect(r.cell(2, 2).wet).toBe(true);
    expect(r.cell(0, 2).wet).toBe(true);
  });

  it('rain on a cell keeps it dry-proof for the whole run, however long the fire next to it lasts', () => {
    // Rain at (0,5) wets cols 4..6, so the tree at (0,4) touches burning houses for many ticks.
    const r = run(['hhhht'], [rain(0, 5), spark(0, 0)]);
    expect(r.frames.length).toBeGreaterThanOrEqual(6);
    expect(r.cell(0, 3).status).toBe('destroyed');
    expect(r.cell(0, 4)).toMatchObject({
      element: 'tree',
      status: 'intact',
      wet: true,
    });
  });
});

describe('floods resolve before explosion ignitions', () => {
  it('a cell next to a destroyed water tower and a destroyed tank in the same step stays dry-proof', () => {
    // The meteor (2,2) has the 3x3 crater rows 1-3, cols 1-3. It destroys the tank (1,1) and
    // the water tower (1,2) together. Row-major order would let the tank blast first; the
    // flood must win. (0,1) and (0,2) are in both rings, so they end up wet and not burning.
    // (0,0) is only in the tank ring, (0,3) only in the flood.
    const r = run(['tttt.', '.kw..', '.....', '.....'], [meteor(2, 2)]);
    const f0 = r.frame(0);
    expect(f0.events.blasts).toEqual([
      { cell: at(1, 1), kind: 'ring' },
      { cell: at(2, 2), kind: 'shock' },
    ]);
    for (const col of [1, 2]) {
      expect(f0.cells[at(0, col)]).toMatchObject({
        element: 'tree',
        wet: true,
        status: 'intact',
      });
    }
    expect(f0.cells[at(0, 0)]?.status).toBe('burning');
    expect(f0.cells[at(0, 3)]).toMatchObject({ status: 'intact', wet: true });
  });
});

describe('ignition is simultaneous', () => {
  it('a cell lit this tick does not light its neighbors until the next tick', () => {
    const r = run(['tttt'], [spark(0, 0)]);
    expect(r.cell(0, 1, 1).status).toBe('burning');
    expect(r.cell(0, 2, 1).status).toBe('intact');
  });

  it('a cell destroyed this tick still lit its neighbors this tick', () => {
    const r = run(['tt'], [spark(0, 0)]);
    expect(r.cell(0, 0, 1).status).toBe('destroyed');
    expect(r.cell(0, 1, 1).status).toBe('burning');
  });
});

describe('end of the run', () => {
  it('stops when nothing burns, well before the 200 tick cap', () => {
    const rows = Array.from({ length: 12 }, () => 'hhhhhhhhhhhh');
    const r = run(rows, [spark(0, 0)]);
    expect(r.stats.capped).toBe(false);
    expect(r.stats.ticks).toBeLessThan(MAX_TICKS);
    expect(r.frames).toHaveLength(r.stats.ticks + 1);
    expect(r.last.cells.some((c) => c.status === 'burning')).toBe(false);
  });

  it('with no fire source the run has only the setup frame', () => {
    const r = run(['ttt'], []);
    expect(r.frames).toHaveLength(1);
    expect(r.stats.ticks).toBe(0);
  });
});

describe('determinism', () => {
  const rows = ['hhtt', 'tkDh', 'tTwH', 'ttt='];
  const placements = [rain(2, 1), spark(0, 0), meteor(1, 2)] as const;

  it('same input, same output, every time', () => {
    const day = dayOf(rows);
    const a = simulate(day, placements);
    const b = simulate(day, placements);
    const c = simulate(structuredClone(day), structuredClone([...placements]));
    expect(a).toEqual(b);
    expect(a).toEqual(c);
  });

  it('survives a JSON round trip of the input (what the server receives)', () => {
    const day = dayOf(rows);
    const direct = simulate(day, placements);
    const viaJson = simulate(
      JSON.parse(JSON.stringify(day)) as typeof day,
      JSON.parse(JSON.stringify(placements)) as typeof placements
    );
    expect(viaJson).toEqual(direct);
  });

  it('does not mutate its input', () => {
    const day = dayOf(rows);
    const before = JSON.stringify([day, placements]);
    simulate(day, placements);
    expect(JSON.stringify([day, placements])).toBe(before);
  });

  it('frames are independent snapshots', () => {
    const r = run(['tt'], [spark(0, 0)]);
    expect(r.frame(0).cells[0]?.status).toBe('burning');
    expect(r.frame(1).cells[0]?.status).toBe('destroyed');
  });
});
