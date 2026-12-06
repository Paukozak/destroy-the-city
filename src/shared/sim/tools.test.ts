import { describe, expect, it } from 'vitest';
import { DIRECTION_STEP } from './elements';
import {
  at,
  bulldozer,
  countWet,
  makeMap,
  meteor,
  rain,
  run,
  spark,
  wind,
  withCell,
} from './testkit';
import type { Direction } from './types';

describe('spark', () => {
  it('ignites the chosen cell', () => {
    const r = run(['t'], [spark(0, 0)]);
    expect(r.cell(0, 0, 0)).toMatchObject({ status: 'burning', burnLeft: 1 });
    expect(r.frame(0).events.ignited).toEqual([at(0, 0)]);
  });

  it('ignites a tower directly, without needing 2 burning neighbors', () => {
    const r = run(['T'], [spark(0, 0)]);
    expect(r.cell(0, 0, 0)).toMatchObject({ status: 'burning', burnLeft: 3 });
  });

  it('does nothing on a wet cell', () => {
    const r = run(['t'], [rain(0, 0), spark(0, 0)]);
    expect(r.frames).toHaveLength(1);
    expect(r.cell(0, 0)).toMatchObject({ status: 'intact', wet: true });
  });

  it('does nothing on ground, road, pond or ruins', () => {
    const r = run(['.=~#'], [spark(0, 0)]);
    expect(r.frames).toHaveLength(1);
    for (const c of [1, 2, 3]) {
      const sparked = run(['.=~#'], [spark(0, c)]);
      expect(sparked.frames).toHaveLength(1);
      expect(sparked.stats.cellsDestroyed).toBe(0);
    }
  });
});

describe('meteor', () => {
  it('instantly destroys a 2x2 area, top-left at the chosen cell', () => {
    const r = run(['tttt', 'tttt', 'tttt'], [meteor(0, 1)]);
    const f0 = r.frame(0);
    expect(f0.events.destroyed).toEqual([
      at(0, 1),
      at(0, 2),
      at(1, 1),
      at(1, 2),
    ]);
    for (const [rr, cc] of [
      [0, 1],
      [0, 2],
      [1, 1],
      [1, 2],
    ] as const) {
      expect(f0.cells[at(rr, cc)]).toMatchObject({
        element: 'ruins',
        status: 'destroyed',
      });
    }
    expect(f0.cells[at(0, 0)]?.status).toBe('intact');
    expect(f0.cells[at(2, 1)]?.status).toBe('intact');
    expect(r.frames).toHaveLength(1);
    expect(r.stats.cellsDestroyed).toBe(4);
    expect(r.stats.baseScore).toBe(4);
  });

  it('works on wet cells', () => {
    const r = run(['tt', 'tt'], [rain(0, 0), meteor(0, 0)]);
    expect(r.stats.cellsDestroyed).toBe(4);
  });

  it('leaves road, pond, ruins and ground alone', () => {
    const r = run(['=~', '#.'], [meteor(0, 0)]);
    expect(r.stats.cellsDestroyed).toBe(0);
    expect(r.cell(0, 0).element).toBe('road');
    expect(r.cell(0, 1).element).toBe('pond');
    expect(r.cell(1, 0).status).toBe('intact');
  });

  it('a destroyed tank explodes right away (ring)', () => {
    const r = run(['ttt', 'tk.', '...'], [meteor(1, 1)]);
    const f0 = r.frame(0);
    expect(f0.events.blasts).toEqual([{ cell: at(1, 1), kind: 'ring' }]);
    expect(f0.cells[at(0, 0)]?.status).toBe('burning');
    expect(f0.cells[at(0, 2)]?.status).toBe('burning');
    expect(f0.cells[at(1, 0)]?.status).toBe('burning');
  });

  it('a destroyed depot explodes right away (5x5)', () => {
    const map = withCell(makeMap(['', '', '..D']), 0, 0, 't');
    const r = run(map, [meteor(2, 2)]);
    const f0 = r.frame(0);
    expect(f0.events.blasts).toEqual([{ cell: at(2, 2), kind: 'area' }]);
    expect(f0.cells[at(0, 0)]?.status).toBe('burning');
    expect(f0.cells[at(0, 0)]?.burnLeft).toBe(1);
  });

  it('a destroyed water tower floods its neighbors right away', () => {
    const r = run(['...', '.w.', '...'], [meteor(1, 1)]);
    expect(countWet(r.frame(0))).toBe(8);
  });

  it('sets nothing on fire by itself', () => {
    const r = run(['tt', 'tt'], [meteor(0, 0)]);
    expect(r.frames).toHaveLength(1);
    expect(r.frame(0).events.ignited).toEqual([]);
  });
});

describe('rain', () => {
  it('wets a 3x3 area centered on the chosen cell', () => {
    const r = run([], [rain(5, 5)]);
    const f0 = r.frame(0);
    expect(countWet(f0)).toBe(9);
    for (let rr = 4; rr <= 6; rr++)
      for (let cc = 4; cc <= 6; cc++)
        expect(f0.cells[at(rr, cc)]?.wet).toBe(true);
  });

  it('is clipped at the board edges', () => {
    expect(countWet(run([], [rain(0, 0)]).frame(0))).toBe(4);
    expect(countWet(run([], [rain(11, 5)]).frame(0))).toBe(6);
  });

  it('wet cells do not ignite, the fire stops there', () => {
    const r = run(['ttttt'], [rain(0, 2), spark(0, 0)]);
    // Rain wets cols 1..3 (rows 0..1). The spark at col 0 cannot spread.
    expect(r.cell(0, 1).status).toBe('intact');
    expect(r.cell(0, 4).status).toBe('intact');
    expect(r.stats.cellsDestroyed).toBe(1);
  });

  it('wetness lasts the whole run', () => {
    const r = run(['tt.tt'], [rain(0, 3), spark(0, 0)]);
    expect(r.frames.length).toBeGreaterThan(1);
    expect(r.cell(0, 3, 0).wet).toBe(true);
    expect(r.cell(0, 3).wet).toBe(true);
  });
});

describe('bulldozer', () => {
  it('turns 3 cells in a row (h) into ruins, without burning', () => {
    const r = run(['tttt'], [bulldozer(0, 1, 'h')]);
    const f0 = r.frame(0);
    expect(f0.events.bulldozed).toEqual([at(0, 1), at(0, 2), at(0, 3)]);
    for (const c of [1, 2, 3]) {
      expect(f0.cells[at(0, c)]).toMatchObject({
        element: 'ruins',
        status: 'intact',
      });
    }
    expect(f0.cells[at(0, 0)]?.element).toBe('tree');
  });

  it('turns 3 cells in a column (v) into ruins', () => {
    const r = run(['t', 't', 't', 't'], [bulldozer(1, 0, 'v')]);
    expect(r.frame(0).events.bulldozed).toEqual([at(1, 0), at(2, 0), at(3, 0)]);
    expect(r.cell(0, 0).element).toBe('tree');
    expect(r.cell(3, 0).element).toBe('ruins');
  });

  it('gives no points: bulldozed cells are not destroyed', () => {
    const r = run(['hhh'], [bulldozer(0, 0, 'h')]);
    expect(r.stats.cellsDestroyed).toBe(0);
    expect(r.stats.baseScore).toBe(0);
    expect(r.stats.buildingsDestroyed).toBe(0);
    expect(r.stats.buildingsTotal).toBe(3);
  });

  it('acts as a firebreak', () => {
    const r = run(['tttttt'], [bulldozer(0, 2, 'h'), spark(0, 0)]);
    expect(r.cell(0, 1).status).toBe('destroyed');
    expect(r.cell(0, 5).status).toBe('intact');
    expect(r.cell(0, 5).element).toBe('tree');
  });

  it('triggers no effects: a bulldozed tank, depot or water tower stays quiet', () => {
    const r = run(['kDw', 't..'], [bulldozer(0, 0, 'h')]);
    const f0 = r.frame(0);
    expect(f0.events.blasts).toEqual([]);
    expect(f0.events.wetted).toEqual([]);
    expect(f0.events.ignited).toEqual([]);
    expect(f0.events.destroyed).toEqual([]);
  });

  it('a bulldozed tank next to a fire never explodes', () => {
    const r = run(['tkt'], [bulldozer(0, 1, 'h'), spark(0, 0)]);
    expect(r.frames.every((f) => f.events.blasts.length === 0)).toBe(true);
    expect(r.cell(0, 1).element).toBe('ruins');
  });

  it('leaves road, pond and ground untouched', () => {
    const r = run(['=~.t'], [bulldozer(0, 0, 'h')]);
    expect(r.cell(0, 0).element).toBe('road');
    expect(r.cell(0, 1).element).toBe('pond');
    expect(r.cell(0, 2).element).toBe('empty');
    expect(r.frame(0).events.bulldozed).toEqual([]);
  });
});

describe('wind', () => {
  const DIRS: Direction[] = ['N', 'E', 'S', 'W'];

  // Source at (5,5), a road right next to it in the wind direction, a tree 2 tiles away.
  const jumpMap = (dir: Direction): string[] => {
    const { dr, dc } = DIRECTION_STEP[dir];
    let map = makeMap([]);
    map = withCell(map, 5, 5, 't');
    map = withCell(map, 5 + dr, 5 + dc, '=');
    map = withCell(map, 5 + 2 * dr, 5 + 2 * dc, 't');
    // A tree on the opposite side, 2 tiles away, must not be reached.
    map = withCell(map, 5 - 2 * dr, 5 - 2 * dc, 't');
    map = withCell(map, 5 - dr, 5 - dc, '=');
    return map;
  };

  it.each(DIRS)('%s: fire jumps a 1-cell road in the wind direction', (dir) => {
    const { dr, dc } = DIRECTION_STEP[dir];
    const calm = run(jumpMap(dir), [spark(5, 5)]);
    expect(calm.cell(5 + 2 * dr, 5 + 2 * dc).status).toBe('intact');

    const windy = run(jumpMap(dir), [wind(dir), spark(5, 5)]);
    expect(windy.cell(5 + 2 * dr, 5 + 2 * dc, 1).status).toBe('burning');
    // Not against the wind.
    expect(windy.cell(5 - 2 * dr, 5 - 2 * dc).status).toBe('intact');
  });

  it('adds reach, normal contact still works', () => {
    const r = run(['tttt'], [wind('E'), spark(0, 0)]);
    expect(r.cell(0, 1, 1).status).toBe('burning');
    expect(r.cell(0, 2, 1).status).toBe('burning');
    expect(r.cell(0, 3, 1).status).toBe('intact');
  });

  it('blows during the whole run, so the fire keeps jumping', () => {
    const r = run(['t=t=t=t'], [wind('E'), spark(0, 0)]);
    for (const c of [0, 2, 4, 6]) expect(r.cell(0, c).status).toBe('destroyed');
  });

  it('counts as a burning neighbor for a tower (needs 2)', () => {
    // The tree at (0,1) is a neighbor, the house at (0,0) reaches (0,2) through the wind.
    const calm = run(['htT'], [spark(0, 0)]);
    expect(calm.cell(0, 2).status).toBe('intact');
    const windy = run(['htT'], [wind('E'), spark(0, 0)]);
    expect(windy.cell(0, 2, 2)).toMatchObject({
      status: 'burning',
      burnLeft: 3,
    });
  });

  it('counts as real neighboring fire for a depot (needs 2)', () => {
    const calm = run(['htD'], [spark(0, 0)]);
    expect(calm.cell(0, 2).status).toBe('intact');
    const windy = run(['htD'], [wind('E'), spark(0, 0)]);
    expect(windy.cell(0, 2, 2)).toMatchObject({
      status: 'burning',
      burnLeft: 2,
    });
  });

  it('does not light a wet cell', () => {
    const r = run(['t=t'], [wind('E'), rain(0, 2), spark(0, 0)]);
    expect(r.cell(0, 2).status).toBe('intact');
  });

  it('does nothing special at the board edge', () => {
    const r = run([], [wind('E'), spark(0, 11)]);
    expect(r.frames).toHaveLength(1);
  });
});

describe('tool order: Rain, Bulldozer, Wind, Meteor, Spark', () => {
  it('does not depend on the order of the placements array', () => {
    const rows = ['ttt', 'tkt', 'ttt'];
    const placements = [rain(0, 0), meteor(1, 1), wind('S')];
    const a = run(rows, placements);
    const b = run(rows, [...placements].reverse());
    expect(a.frames).toEqual(b.frames);
    expect(a.stats).toEqual(b.stats);
  });

  it('rain goes before spark: a spark on a rained cell does nothing', () => {
    const r = run(['t'], [spark(0, 0), rain(0, 0)]);
    expect(r.frames).toHaveLength(1);
  });

  it('meteor goes before spark: a spark on a meteor cell finds only ruins', () => {
    const r = run(['t'], [spark(0, 0), meteor(0, 0)]);
    expect(r.frames).toHaveLength(1);
    expect(r.stats.cellsDestroyed).toBe(1);
  });

  it('rain goes before meteor: the blast of a destroyed tank skips rained cells', () => {
    // Rain wets (0,0),(0,1),(1,0),(1,1). Tank at (1,1) is destroyed by the meteor.
    const r = run(['tt.', 'tk.', '...'], [meteor(1, 1), rain(0, 0)]);
    expect(r.cell(0, 0, 0)).toMatchObject({ status: 'intact', wet: true });
    expect(r.cell(1, 0, 0)).toMatchObject({ status: 'intact', wet: true });
  });

  it('bulldozer goes before meteor: a bulldozed tank is not destroyed, so it never explodes', () => {
    const r = run(['ttt', 'tkt', 'ttt'], [meteor(1, 1), bulldozer(1, 0, 'h')]);
    expect(r.frame(0).events.blasts).toEqual([]);
    expect(r.frames).toHaveLength(1);
    // The bulldozer took (1,0), (1,1), (1,2). The meteor only destroyed the 2 trees below.
    expect(r.stats.cellsDestroyed).toBe(2);
    expect(r.cell(1, 1).status).toBe('intact');
  });
});
