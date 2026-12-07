import { describe, expect, it } from 'vitest';
import { bulldozer, dayOf, meteor, run, spark } from './testkit';
import { validateDay } from './validate';
import type { Mission } from './types';

const progress = (
  rows: string[],
  placements: Parameters<typeof run>[1],
  mission: Mission
) => run(rows, placements, mission).stats.mission;

describe('mission: destroyCountAndSurvive', () => {
  const mission: Mission = {
    type: 'destroyCountAndSurvive',
    element: 'house',
    count: 2,
    survive: 'hospital',
  };

  it('passes when enough houses fall and the hospital keeps its element', () => {
    // The fire burns the 3 houses on the left; the road stops it before the hospital.
    const p = progress(['hhh=H'], [spark(0, 0)], mission);
    expect(p).toEqual({
      type: 'destroyCountAndSurvive',
      current: 3,
      target: 2,
      passed: true,
      survivorsLost: 0,
    });
  });

  it('fails when the hospital burns too, and says so', () => {
    const p = progress(['hhh', 'hHh'], [spark(0, 0)], mission);
    expect(p).toMatchObject({ current: 5, passed: false, survivorsLost: 1 });
  });

  it('fails when too few houses fall, even if the hospital is safe', () => {
    const p = progress(['h=hh=H'], [spark(0, 0)], mission);
    expect(p).toMatchObject({ current: 1, target: 2, passed: false });
    expect(p.survivorsLost).toBe(0);
  });

  it('a bulldozed hospital does not survive', () => {
    const p = progress(['hhh=H'], [spark(0, 0), bulldozer(0, 4, 'v')], mission);
    expect(p).toMatchObject({ passed: false, survivorsLost: 1 });
  });

  it('counts what a meteor destroys', () => {
    const p = progress(['hh.....H'], [meteor(0, 1)], mission);
    expect(p).toMatchObject({ current: 2, passed: true });
  });
});

describe('mission: destroyPercentAndSurvive', () => {
  const mission: Mission = {
    type: 'destroyPercentAndSurvive',
    percent: 50,
    survive: 'tank',
  };

  it('does not count the protected element in the percentage', () => {
    // 4 buildings besides the tank: 50% is 2.
    const p = progress(['hhhh=k'], [spark(0, 0)], mission);
    expect(p).toEqual({
      type: 'destroyPercentAndSurvive',
      current: 4,
      target: 2,
      passed: true,
      survivorsLost: 0,
    });
  });

  it('rounds the target up to a whole building', () => {
    const p = progress(['hhh==k'], [spark(0, 0)], {
      type: 'destroyPercentAndSurvive',
      percent: 50,
      survive: 'tank',
    });
    expect(p.target).toBe(2); // 50% of 3 = 1.5 -> 2
  });

  it('fails when the tank is destroyed, even above the percentage', () => {
    const p = progress(['hhhhk'], [spark(0, 0)], mission);
    expect(p).toMatchObject({ passed: false, survivorsLost: 1 });
  });

  it('fails below the percentage', () => {
    const p = progress(['h=hhhh=k'], [spark(0, 0)], mission);
    expect(p).toMatchObject({ current: 1, target: 3, passed: false });
  });

  it('trees do not count as buildings', () => {
    const p = progress(['tttt=hh=k'], [spark(0, 0)], mission);
    expect(p).toMatchObject({ current: 0, target: 1, passed: false });
  });
});

describe('validateDay for the missions with a survivor', () => {
  const MAP = ['hhtt', 'tkDh', 'tTwH', 'ttt='];
  const NO_HOSPITAL = ['hhtt', 'tkDh', 'tTwt', 'ttt='];
  const check = (mission: Mission, map: readonly string[] = MAP) =>
    validateDay({
      ...dayOf(map, mission),
      loadout: ['spark', 'meteor', 'rain'],
    });

  it('accepts well formed ones', () => {
    expect(
      check({
        type: 'destroyCountAndSurvive',
        element: 'house',
        count: 3,
        survive: 'hospital',
      })
    ).toEqual([]);
    expect(
      check({ type: 'destroyPercentAndSurvive', percent: 60, survive: 'tank' })
    ).toEqual([]);
  });

  it('rejects a count above what the map holds, or the same element twice', () => {
    expect(
      check({
        type: 'destroyCountAndSurvive',
        element: 'house',
        count: 9,
        survive: 'tank',
      }).join()
    ).toMatch(/asks to destroy 9 house but the map has 3/);
    expect(
      check({
        type: 'destroyCountAndSurvive',
        element: 'house',
        count: 1,
        survive: 'house',
      }).join()
    ).toMatch(/different elements/);
  });

  it('rejects a survivor the map does not have', () => {
    expect(
      check(
        { type: 'destroyPercentAndSurvive', percent: 50, survive: 'hospital' },
        NO_HOSPITAL
      ).join()
    ).toMatch(/survive hospital but the map has none/);
    expect(
      check(
        {
          type: 'destroyCountAndSurvive',
          element: 'house',
          count: 1,
          survive: 'hospital',
        },
        NO_HOSPITAL
      ).join()
    ).toMatch(/survive hospital but the map has none/);
  });

  it('rejects a bad percent', () => {
    for (const percent of [0, 101, 50.5]) {
      expect(
        check({ type: 'destroyPercentAndSurvive', percent, survive: 'tank' })
          .length
      ).toBeGreaterThan(0);
    }
  });
});
