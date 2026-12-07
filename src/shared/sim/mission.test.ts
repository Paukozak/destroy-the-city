import { describe, expect, it } from 'vitest';
import { bulldozer, meteor, run, spark } from './testkit';
import type { Mission } from './types';

const progress = (
  rows: string[],
  placements: Parameters<typeof run>[1],
  mission: Mission
) => run(rows, placements, mission).stats.mission;

describe('mission: destroyCount', () => {
  const mission: Mission = { type: 'destroyCount', element: 'house', count: 3 };

  it('passes when enough cells of that element are destroyed', () => {
    expect(progress(['hhh'], [spark(0, 0)], mission)).toEqual({
      type: 'destroyCount',
      current: 3,
      target: 3,
      passed: true,
    });
  });

  it('fails when too few are destroyed, and reports the progress', () => {
    const p = progress(['hh=h'], [spark(0, 0)], mission);
    expect(p).toMatchObject({ current: 2, target: 3, passed: false });
  });

  it('ignores other elements', () => {
    expect(progress(['ttt'], [spark(0, 0)], mission)).toMatchObject({
      current: 0,
      passed: false,
    });
  });

  it('bulldozed buildings count as destroyed (method any)', () => {
    const p = progress(['hhh'], [bulldozer(0, 0, 'h')], mission);
    expect(p).toMatchObject({ current: 3, passed: true });
  });

  it('but not for a burn mission', () => {
    const p = progress(['hhh'], [bulldozer(0, 0, 'h')], {
      ...mission,
      method: 'burn',
    });
    expect(p).toMatchObject({ current: 0, passed: false });
  });
});

describe('mission: destroyAll', () => {
  const mission: Mission = { type: 'destroyAll', element: 'tank' };

  it('passes when every tank is destroyed', () => {
    const p = progress(['kk'], [spark(0, 0)], mission);
    expect(p).toMatchObject({ current: 2, target: 2, passed: true });
  });

  it('fails when one tank is left', () => {
    const p = progress(['k=k'], [spark(0, 0)], mission);
    expect(p).toMatchObject({ current: 1, target: 2, passed: false });
  });

  it('a bulldozed tank is destroyed (method any), without exploding', () => {
    const p = progress(['kk'], [bulldozer(0, 1, 'h'), spark(0, 0)], mission);
    expect(p).toMatchObject({ current: 2, target: 2, passed: true });
  });

  it('a bulldozed tank does not count for a burn mission', () => {
    const p = progress(['kk'], [bulldozer(0, 1, 'h'), spark(0, 0)], {
      ...mission,
      method: 'burn',
    });
    expect(p).toMatchObject({ current: 1, target: 2, passed: false });
  });

  it('never passes on a map without that element (the day validator rejects such days)', () => {
    const p = progress(['ttt'], [spark(0, 0)], mission);
    expect(p).toMatchObject({ current: 0, target: 0, passed: false });
  });
});

describe('mission: destroyAndSurvive (destroy the Tower while the Hospital survives)', () => {
  const mission: Mission = {
    type: 'destroyAndSurvive',
    destroy: 'tower',
    survive: 'hospital',
  };

  it('passes when the tower falls and the hospital keeps its element', () => {
    const p = progress(['T....H'], [meteor(0, 0)], mission);
    expect(p).toMatchObject({ current: 1, target: 1, passed: true });
  });

  it('fails when the hospital is destroyed too', () => {
    const p = progress(['TH'], [meteor(0, 0)], mission);
    expect(p).toMatchObject({ current: 1, target: 1, passed: false });
  });

  it('fails when the tower is still standing', () => {
    const p = progress(['T....H'], [meteor(0, 3)], mission);
    expect(p.passed).toBe(false);
    expect(p.current).toBe(0);
  });

  it('reports survivorsLost: 0 when the hospital is safe, 1 when it is lost', () => {
    expect(progress(['T....H'], [meteor(0, 0)], mission).survivorsLost).toBe(0);
    expect(progress(['TH'], [meteor(0, 0)], mission).survivorsLost).toBe(1);
    // Bulldozed also counts as lost: it no longer holds its original element.
    const bulldozed = progress(['T....H'], [bulldozer(0, 5, 'v')], mission);
    expect(bulldozed.survivorsLost).toBe(1);
  });

  it('survivorsLost only exists for this mission type', () => {
    const p = progress(['hhh'], [spark(0, 0)], {
      type: 'destroyCount',
      element: 'house',
      count: 1,
    });
    expect('survivorsLost' in p).toBe(false);
  });

  it('a bulldozed hospital (ruins) does NOT survive', () => {
    const p = progress(
      ['T....H'],
      [meteor(0, 0), bulldozer(0, 5, 'v')],
      mission
    );
    expect(p.current).toBe(1);
    expect(p.passed).toBe(false);
  });
});

describe('mission: destroyPercent', () => {
  it('uses integer math: the target is rounded up', () => {
    // 3 buildings, 50% -> 1.5 -> 2.
    const mission: Mission = { type: 'destroyPercent', percent: 50 };
    expect(progress(['hh=h'], [spark(0, 0)], mission)).toMatchObject({
      current: 2,
      target: 2,
      passed: true,
    });
    expect(progress(['h=h=h'], [spark(0, 0)], mission)).toMatchObject({
      current: 1,
      target: 2,
      passed: false,
    });
  });

  it('trees are not buildings', () => {
    const mission: Mission = { type: 'destroyPercent', percent: 100 };
    const r = run(['tth'], [spark(0, 0)], mission);
    // Fire burns both trees, then the house: 1 of 1 building.
    expect(r.stats.buildingsTotal).toBe(1);
    expect(r.stats.buildingsDestroyed).toBe(1);
    const noHouse = run(['tt=h'], [spark(0, 0)], mission);
    expect(noHouse.stats.cellsDestroyed).toBe(2);
    expect(noHouse.stats.mission).toMatchObject({ current: 0, passed: false });
  });

  it('a bulldozed building counts as destroyed (any) but not for a burn mission', () => {
    // 4 houses. The bulldozer takes cols 2 and 3, the fire burns cols 0 and 1.
    const any = progress(['hhhh'], [bulldozer(0, 2, 'h'), spark(0, 0)], {
      type: 'destroyPercent',
      percent: 75,
    });
    expect(any).toEqual({
      type: 'destroyPercent',
      current: 4,
      target: 3,
      passed: true,
    });
    const burn = progress(['hhhh'], [bulldozer(0, 2, 'h'), spark(0, 0)], {
      type: 'destroyPercent',
      percent: 75,
      method: 'burn',
    });
    expect(burn).toMatchObject({ current: 2, target: 3, passed: false });
    const half = progress(['hhhh'], [bulldozer(0, 2, 'h'), spark(0, 0)], {
      type: 'destroyPercent',
      percent: 50,
      method: 'burn',
    });
    expect(half).toMatchObject({ current: 2, target: 2, passed: true });
  });

  it('counts tank, depot, tower, hospital, water tower and house as buildings', () => {
    const r = run(['hkDTHw'], [], { type: 'destroyPercent', percent: 100 });
    expect(r.stats.buildingsTotal).toBe(6);
  });
});

describe('score', () => {
  const RING = ['ttt', 'tkt', 'ttt'];

  it('is the sum of the Value of every destroyed cell', () => {
    // Tank 3 + 8 trees. The mission does not pass.
    const r = run(RING, [spark(1, 1)], {
      type: 'destroyCount',
      element: 'house',
      count: 1,
    });
    expect(r.stats.baseScore).toBe(11);
    expect(r.stats.missionBonus).toBe(0);
    expect(r.stats.score).toBe(11);
    expect(r.stats.cellsDestroyed).toBe(9);
    expect(r.stats.destroyedByElement).toEqual({ tank: 1, tree: 8 });
  });

  it('adds 50 when the mission passes', () => {
    const r = run(RING, [spark(1, 1)], { type: 'destroyAll', element: 'tank' });
    expect(r.stats.mission.passed).toBe(true);
    expect(r.stats.missionBonus).toBe(50);
    expect(r.stats.score).toBe(61);
  });

  it('demolition scores the full value of what the Dozer flattens', () => {
    // Three trees, 1 point each. The mission (every tank) is not met.
    const r = run(RING, [bulldozer(0, 0, 'h')], {
      type: 'destroyAll',
      element: 'tank',
    });
    expect(r.stats.score).toBe(3);
    expect(r.stats.demolished).toBe(3);
  });

  it.each([
    ['t', 1],
    ['h', 2],
    ['T', 5],
    ['H', 5],
    ['k', 3],
    ['D', 6],
    ['w', 3],
  ] as const)('a destroyed "%s" is worth %i', (char, value) => {
    const r = run([char], [meteor(0, 0)]);
    expect(r.stats.baseScore).toBe(value);
  });
});
