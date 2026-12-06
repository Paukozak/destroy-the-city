import { describe, expect, it } from 'vitest';
import { DAY_ONE } from '../../shared/days';
import { ELEMENT_RULES, ELEMENTS, simulate } from '../../shared/sim';
import type { Cell, Element, MissionProgress } from '../../shared/sim';
import {
  TOOL_DETAIL,
  coachLine,
  describeCell,
  describeElement,
  missionChips,
  missionTitle,
  scoreRows,
} from './text';

describe('describeElement', () => {
  it('has one sentence per element, built from the rule table', () => {
    for (const e of ELEMENTS) {
      const text = describeElement(e);
      expect(text.length).toBeGreaterThan(10);
      expect(text.endsWith('.')).toBe(true);
    }
    expect(describeElement('tower')).toBe(
      'TOWER: lights at 2 BURNING NEIGHBORS, burns 3 TICKS, worth 5.'
    );
    expect(describeElement('tree')).toContain('1 BURNING NEIGHBOR,');
    expect(describeElement('tree')).toContain('burns 1 TICK,');
  });

  it('mentions the destroy effect of explosives and the water tower', () => {
    expect(describeElement('tank')).toContain('blasts its 8 neighbors');
    expect(describeElement('depot')).toContain('5x5');
    expect(describeElement('watertower')).toContain('floods');
  });

  it('never states a number that differs from ELEMENT_RULES', () => {
    for (const e of ELEMENTS as readonly Element[]) {
      const rule = ELEMENT_RULES[e];
      if (!rule.flammable) continue;
      expect(describeElement(e)).toContain(`worth ${rule.value}.`);
      expect(describeElement(e)).toContain(`lights at ${rule.igniteAt} `);
    }
  });
});

describe('describeCell', () => {
  const cell = (over: Partial<Cell>): Cell => ({
    element: 'house',
    status: 'intact',
    wet: false,
    burnLeft: 0,
    ...over,
  });

  it('adds the state of the cell', () => {
    expect(describeCell(cell({}))).toBe(describeElement('house'));
    expect(describeCell(cell({ status: 'burning', burnLeft: 1 }))).toContain(
      'BURNING'
    );
    expect(describeCell(cell({ wet: true }))).toContain('WET');
  });

  it('does not call a road wet', () => {
    expect(describeCell(cell({ element: 'road', wet: true }))).toBe(
      describeElement('road')
    );
  });
});

describe('mission text', () => {
  it('titles every mission type', () => {
    expect(missionTitle(DAY_ONE.mission)).toBe(
      'DESTROY EVERY TANK. SAVE THE HOSPITAL.'
    );
    expect(
      missionTitle({ type: 'destroyCount', element: 'house', count: 3 })
    ).toBe('DESTROY 3 HOUSES');
    expect(missionTitle({ type: 'destroyPercent', percent: 60 })).toBe(
      'DESTROY 60% OF BUILDINGS'
    );
  });

  it('chips for destroy-and-survive show the count and the safe/lost state', () => {
    const base: MissionProgress = {
      type: 'destroyAndSurvive',
      current: 1,
      target: 3,
      passed: false,
      survivorsLost: 0,
    };
    expect(missionChips(DAY_ONE.mission, base)).toEqual([
      { label: 'TANKS', value: '1/3', state: 'todo' },
      { label: 'HOSPITAL', value: 'SAFE', state: 'done' },
    ]);
    const lost = { ...base, current: 3, survivorsLost: 1 };
    expect(missionChips(DAY_ONE.mission, lost)).toEqual([
      { label: 'TANKS', value: '3/3', state: 'done' },
      { label: 'HOSPITAL', value: 'LOST', state: 'bad' },
    ]);
  });

  it('a single chip for the other mission types', () => {
    const progress: MissionProgress = {
      type: 'destroyCount',
      current: 2,
      target: 3,
      passed: false,
    };
    expect(
      missionChips(
        { type: 'destroyCount', element: 'house', count: 3 },
        progress
      )
    ).toEqual([{ label: 'HOUSES', value: '2/3', state: 'todo' }]);
  });
});

describe('scoreRows', () => {
  it('lists every destroyed element with its points, plus the bonus, and sums to the score', () => {
    const r = simulate(DAY_ONE, [
      { tool: 'spark', row: 6, col: 3 },
      { tool: 'wind', dir: 'E' },
      { tool: 'bulldozer', row: 2, col: 9, orientation: 'v' },
    ]);
    if (!r.ok) throw new Error(r.errors.join('; '));
    const rows = scoreRows(r.stats);
    expect(rows.at(-1)).toEqual({ label: 'MISSION BONUS', points: 50 });
    expect(rows.reduce((sum, row) => sum + row.points, 0)).toBe(r.stats.score);
    expect(rows.some((row) => row.label === '3 x TANKS')).toBe(true);
  });

  it('has no bonus row when the mission fails', () => {
    const r = simulate(DAY_ONE, [{ tool: 'spark', row: 1, col: 1 }]);
    if (!r.ok) throw new Error(r.errors.join('; '));
    expect(
      scoreRows(r.stats).some((row) => row.label === 'MISSION BONUS')
    ).toBe(false);
  });
});

describe('coachLine', () => {
  it('walks the player through the steps', () => {
    expect(
      coachLine({ tool: null, previewing: false, placedCount: 0, canGo: false })
        .title
    ).toBe('STEP 1: PICK A TOOL BELOW.');
    const place = coachLine({
      tool: 'spark',
      previewing: false,
      placedCount: 0,
      canGo: false,
    });
    expect(place.title).toBe('STEP 2: TAP THE MAP TO PLACE IT.');
    expect(place.detail).toBe('SPARK = STARTS A FIRE.');
    expect(
      coachLine({
        tool: 'spark',
        previewing: true,
        placedCount: 0,
        canGo: false,
      }).title
    ).toBe('TAP AGAIN TO CONFIRM.');
    expect(
      coachLine({ tool: null, previewing: false, placedCount: 1, canGo: true })
        .title
    ).toBe('STEP 3: PRESS GO!');
  });

  it('describes each tool in one line', () => {
    expect(TOOL_DETAIL.bulldozer).toBe(
      'DOZER = FLATTENS 3 CELLS, FIRE CANNOT CROSS.'
    );
    expect(TOOL_DETAIL.wind).toBe(
      'WIND = FIRE JUMPS ONE EXTRA CELL IN THAT DIRECTION.'
    );
  });

  it('asks for a direction, not a map tap, for wind', () => {
    const wind = coachLine({
      tool: 'wind',
      previewing: false,
      placedCount: 1,
      canGo: false,
    });
    expect(wind.title).toBe('STEP 2: PICK A DIRECTION BELOW.');
  });

  it('says what is missing when something is placed but GO is not ready', () => {
    expect(
      coachLine({ tool: null, previewing: false, placedCount: 1, canGo: false })
        .title
    ).toContain('FIRE STARTER');
  });
});
