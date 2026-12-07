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
  errorsOf,
} from './testkit';
import { parseMap } from './grid';
import { sparkBlockReason } from './simulate';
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

  it('is rejected on a wet cell (Spark guard)', () => {
    expect(errorsOf(['t'], [rain(0, 0), spark(0, 0)])[0]).toContain(
      'nothing to light'
    );
  });

  it('says why a Spark is refused (reason per case)', () => {
    const rows = ['ttttt', 'ttttt', 'ttttt', 'ttttt', 'ttttt'];
    const parsed = parseMap(makeMap(rows));
    if (!('elements' in parsed)) throw new Error('bad map');
    const start = parsed.elements;
    // Lit by the Meteor shockwave (ring at distance 2 from the impact).
    expect(sparkBlockReason(start, [meteor(2, 2)], 0, 0)).toBe('shockwave');
    // Destroyed by the Meteor impact or by the Dozer line.
    expect(sparkBlockReason(start, [meteor(2, 2)], 2, 2)).toBe('destroyed');
    expect(sparkBlockReason(start, [bulldozer(0, 0, 'h')], 0, 1)).toBe(
      'destroyed'
    );
    // Wet from a Rain.
    expect(sparkBlockReason(start, [rain(2, 2)], 2, 2)).toBe('wet');
    // Fine: a dry intact tree.
    expect(sparkBlockReason(start, [], 2, 2)).toBeNull();
    // Ground, road, water, ruins and outside the board.
    const flat = parseMap(makeMap(['.=~#']));
    if (!('elements' in flat)) throw new Error('bad map');
    for (const c of [0, 1, 2, 3]) {
      expect(sparkBlockReason(flat.elements, [], 0, c)).toBe('ground');
    }
    expect(sparkBlockReason(start, [], 12, 0)).toBe('ground');
  });

  it('the server rejection names the reason', () => {
    const rows = ['ttttt', 'ttttt', 'ttttt', 'ttttt', 'ttttt'];
    expect(errorsOf(rows, [meteor(2, 2), spark(0, 0)])[0]).toContain(
      '(shockwave)'
    );
    expect(errorsOf(rows, [meteor(2, 2), spark(2, 2)])[0]).toContain(
      '(destroyed)'
    );
    expect(errorsOf(rows, [rain(2, 2), spark(2, 2)])[0]).toContain('(wet)');
    expect(errorsOf(['.'], [spark(0, 0)])[0]).toContain('(ground)');
  });

  it('is rejected on ground, road, pond or ruins (Spark guard)', () => {
    for (const c of [0, 1, 2, 3]) {
      expect(errorsOf(['.=~#'], [spark(0, c)])).toHaveLength(1);
    }
  });
});

describe('meteor', () => {
  const FULL = [
    'tttttttt',
    'tttttttt',
    'tttttttt',
    'tttttttt',
    'tttttttt',
    'tttttttt',
  ];

  it('instantly destroys a 3x3 area centered on the chosen cell', () => {
    const r = run(FULL, [meteor(2, 3)]);
    const f0 = r.frame(0);
    const crater = [];
    for (let rr = 1; rr <= 3; rr++)
      for (let cc = 2; cc <= 4; cc++) crater.push(at(rr, cc));
    expect(f0.events.destroyed).toEqual(crater);
    for (const i of crater) {
      expect(f0.cells[i]).toMatchObject({
        element: 'ruins',
        status: 'destroyed',
      });
    }
    expect(f0.cells[at(0, 3)]?.status).not.toBe('destroyed');
    expect(r.stats.destroyedByElement.tree).toBeGreaterThanOrEqual(9);
  });

  it('clips the crater at the board edges', () => {
    const r = run(FULL, [meteor(0, 0)]);
    expect(r.frame(0).events.destroyed).toEqual([
      at(0, 0),
      at(0, 1),
      at(1, 0),
      at(1, 1),
    ]);
  });

  it('works on wet cells', () => {
    const r = run(['ttt', 'ttt', 'ttt'], [rain(0, 0), meteor(1, 1)]);
    expect(r.frame(0).events.destroyed).toHaveLength(9);
  });

  it('leaves road, pond, ruins and ground alone', () => {
    const r = run(['=~#', '...', '...'], [meteor(1, 1)]);
    expect(r.stats.cellsDestroyed).toBe(0);
    expect(r.cell(0, 0).element).toBe('road');
    expect(r.cell(0, 1).element).toBe('pond');
    expect(r.cell(0, 2).status).toBe('intact');
  });

  it('counts what it destroys for the score and the mission (unlike the bulldozer)', () => {
    const r = run(['ttt', 'thT', 'ttt'], [meteor(1, 1)]);
    expect(r.stats.cellsDestroyed).toBe(9);
    // 7 trees (1 each) + house (2) + tower (5)
    expect(r.stats.baseScore).toBe(7 + 2 + 5);
    expect(r.stats.buildingsDestroyed).toBe(2);
  });

  it('a shockwave ignites the dry flammable cells at distance 2, with no threshold', () => {
    // Impact (2,2): the ring is rows/cols 0 and 4 of the 5x5 square. A Tower (needs 2 burning
    // neighbors) and a House on the ring both catch fire at once.
    const r = run(
      ['T.h..', '.....', '.....', '.....', 't....'],
      [meteor(2, 2)]
    );
    const f0 = r.frame(0);
    expect(f0.cells[at(0, 0)]).toMatchObject({
      status: 'burning',
      burnLeft: 3,
    });
    expect(f0.cells[at(0, 2)]).toMatchObject({
      status: 'burning',
      burnLeft: 2,
    });
    expect(f0.cells[at(4, 0)]).toMatchObject({
      status: 'burning',
      burnLeft: 1,
    });
    expect(f0.events.blasts).toEqual([{ cell: at(2, 2), kind: 'shock' }]);
    expect(f0.events.ignited).toEqual([at(0, 0), at(0, 2), at(4, 0)]);
  });

  it('the shockwave does not reach distance 3, and does not light the crater edge twice', () => {
    const r = run(
      ['t......', '.......', '.......', '.......', '.......', '......t'],
      [meteor(2, 4)]
    );
    // (0,0) is 4 columns away, (5,6) is 3 rows and 2 columns away: both out of range.
    expect(r.frames).toHaveLength(1);
    expect(r.frame(0).events.ignited).toEqual([]);
  });

  it('the shockwave does not ignite wet cells', () => {
    const r = run(
      ['t....', '.....', '.....', '.....', '.....'],
      [rain(0, 0), meteor(2, 2)]
    );
    expect(r.cell(0, 0, 0)).toMatchObject({ status: 'intact', wet: true });
    expect(r.frames).toHaveLength(1);
  });

  it('the shockwave does not ignite a Depot', () => {
    const r = run(
      ['D....', '.....', '.....', '.....', '.....'],
      [meteor(2, 2)]
    );
    expect(r.cell(0, 0, 0)).toMatchObject({
      element: 'depot',
      status: 'intact',
    });
    expect(r.frames).toHaveLength(1);
  });

  it('the shockwave ignores ground, road, pond and ruins', () => {
    const r = run(
      ['.=~#.', '.....', '.....', '.....', '.....'],
      [meteor(2, 2)]
    );
    expect(r.frame(0).events.ignited).toEqual([]);
    expect(r.frames).toHaveLength(1);
  });

  it('a destroyed tank explodes right away (ring), then the shockwave follows', () => {
    // Tank at the crater corner (1,1): its ring reaches (0,0) and (1,0), outside the crater.
    const r = run(
      ['t....', 'tk...', '.....', '.....', '.....'],
      [meteor(2, 2)]
    );
    const f0 = r.frame(0);
    expect(f0.events.blasts).toEqual([
      { cell: at(1, 1), kind: 'ring' },
      { cell: at(2, 2), kind: 'shock' },
    ]);
    expect(f0.cells[at(0, 0)]?.status).toBe('burning');
    expect(f0.cells[at(1, 0)]?.status).toBe('burning');
  });

  it('a destroyed depot explodes right away (5x5)', () => {
    // Depot (2,2) is in the crater of (3,3). Its 5x5 reaches (0,0), which the shockwave
    // (distance 2 from (3,3)) does not.
    const map = withCell(makeMap(['', '', '..D']), 0, 0, 't');
    const r = run(map, [meteor(3, 3)]);
    const f0 = r.frame(0);
    expect(f0.events.blasts).toEqual([
      { cell: at(2, 2), kind: 'area' },
      { cell: at(3, 3), kind: 'shock' },
    ]);
    expect(f0.cells[at(0, 0)]?.status).toBe('burning');
    expect(f0.cells[at(0, 0)]?.burnLeft).toBe(1);
  });

  it('a destroyed water tower floods its neighbors right away', () => {
    const r = run(['...', '.w.', '...'], [meteor(1, 1)]);
    expect(countWet(r.frame(0))).toBe(8);
  });

  it('floods come before the shockwave: a ring cell next to a destroyed water tower stays dry-proof', () => {
    // Impact (1,1): the tower (1,2) floods (1,3), which is on the ring. (3,1) is also on the
    // ring and not wet, so it burns.
    const r = run(['.....', '.twt.', '.....', '.t...'], [meteor(1, 1)]);
    const f0 = r.frame(0);
    expect(f0.cells[at(1, 3)]).toMatchObject({
      element: 'tree',
      status: 'intact',
      wet: true,
    });
    expect(f0.cells[at(3, 1)]?.status).toBe('burning');
  });

  it('is a fire source: a shockwave on a tree line starts a chain reaction', () => {
    const r = run(['ttttt', '.....'], [meteor(0, 0)]);
    // Crater (0,0)-(1,1); ring: (0,2),(1,2),(2,0..2). (0,2) burns, then (0,3), (0,4).
    expect(r.frames.length).toBeGreaterThan(2);
    expect(r.cell(0, 4).status).toBe('destroyed');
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
        status: 'destroyed',
        destroyedBy: 'dozer',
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

  it('counts as destruction with the full value: demolished cells score', () => {
    const r = run(['hhh'], [bulldozer(0, 0, 'h')]);
    expect(r.stats.cellsDestroyed).toBe(3);
    expect(r.stats.demolished).toBe(3);
    expect(r.stats.baseScore).toBe(6);
    expect(r.stats.buildingsDestroyed).toBe(3);
    expect(r.stats.buildingsTotal).toBe(3);
    expect(r.stats.ticks).toBe(0);
  });

  it('leaves road, pond and ground out of the demolition count', () => {
    const r = run(['h=~.'], [bulldozer(0, 0, 'h')]);
    expect(r.stats.demolished).toBe(1);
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
    const r = run(['...........t'], [wind('E'), spark(0, 11)]);
    expect(r.frames).toHaveLength(2);
    expect(r.cell(0, 11).status).toBe('destroyed');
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

  it('rain goes before spark: a spark on a rained cell has nothing to light', () => {
    expect(errorsOf(['t'], [spark(0, 0), rain(0, 0)])).toHaveLength(1);
  });

  it('meteor goes before spark: a spark on a meteor cell finds only ruins', () => {
    expect(errorsOf(['t'], [spark(0, 0), meteor(0, 0)])).toHaveLength(1);
    const r = run(['t'], [meteor(0, 0)]);
    expect(r.frames).toHaveLength(1);
    expect(r.stats.cellsDestroyed).toBe(1);
  });

  it('rain goes before meteor: the blast of a destroyed tank skips rained cells', () => {
    // Rain wets (0,0),(0,1),(1,0),(1,1). The tank (1,1) is destroyed by the meteor (2,2).
    const r = run(['ttt.', 'tk..', '....', '....'], [meteor(2, 2), rain(0, 0)]);
    expect(r.cell(0, 0, 0)).toMatchObject({ status: 'intact', wet: true });
    expect(r.cell(1, 0, 0)).toMatchObject({ status: 'intact', wet: true });
    expect(r.cell(0, 2, 0)).toMatchObject({ status: 'burning' });
  });

  it('bulldozer goes before meteor: a demolished tank never explodes', () => {
    const r = run(['ttt', 'tkt', 'ttt'], [meteor(1, 1), bulldozer(1, 0, 'h')]);
    expect(r.frame(0).events.blasts).toEqual([
      { cell: at(1, 1), kind: 'shock' },
    ]);
    expect(r.frames).toHaveLength(1);
    // The bulldozer took (1,0), (1,1), (1,2): demolished, no blast. The meteor only smashed the
    // 6 trees above and below.
    expect(r.stats.cellsDestroyed).toBe(9);
    expect(r.stats.demolished).toBe(3);
    expect(r.cell(1, 1)).toMatchObject({
      status: 'destroyed',
      destroyedBy: 'dozer',
    });
  });
});
