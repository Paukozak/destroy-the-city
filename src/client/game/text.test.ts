import { describe, expect, it } from 'vitest';
import { DEMO_DAY } from '../../shared/days';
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
    expect(missionTitle(DEMO_DAY.mission)).toBe(
      'DESTROY EVERY TANK. SAVE THE HOSPITAL.'
    );
    expect(
      missionTitle({ type: 'destroyCount', element: 'house', count: 3 })
    ).toBe('DESTROY 3 HOUSES');
    expect(missionTitle({ type: 'destroyPercent', percent: 60 })).toBe(
      'DESTROY 60% OF BUILDINGS'
    );
  });

  it('titles and chips the two missions with a protected element', () => {
    const count = {
      type: 'destroyCountAndSurvive',
      element: 'tower',
      count: 2,
      survive: 'hospital',
    } as const;
    const percent = {
      type: 'destroyPercentAndSurvive',
      percent: 70,
      survive: 'tank',
    } as const;
    expect(missionTitle(count)).toBe('DESTROY 2 TOWERS. SAVE THE HOSPITAL.');
    expect(missionTitle(percent)).toBe(
      'DESTROY 70% OF BUILDINGS. SAVE THE TANKS.'
    );
    const p = (
      type: MissionProgress['type'],
      lost: number
    ): MissionProgress => ({
      type,
      current: 1,
      target: 2,
      passed: false,
      survivorsLost: lost,
    });
    expect(missionChips(count, p(count.type, 0))).toEqual([
      { label: 'TOWERS', value: '1/2', state: 'todo' },
      { label: 'HOSPITAL', value: 'SAFE', state: 'done' },
    ]);
    expect(missionChips(percent, p(percent.type, 1))).toEqual([
      { label: 'BUILDINGS', value: '1/2', state: 'todo' },
      { label: 'TANK', value: 'LOST', state: 'bad' },
    ]);
  });

  it('chips for destroy-and-survive show the count and the safe/lost state', () => {
    const base: MissionProgress = {
      type: 'destroyAndSurvive',
      current: 1,
      target: 3,
      passed: false,
      survivorsLost: 0,
    };
    expect(missionChips(DEMO_DAY.mission, base)).toEqual([
      { label: 'TANKS', value: '1/3', state: 'todo' },
      { label: 'HOSPITAL', value: 'SAFE', state: 'done' },
    ]);
    const lost = { ...base, current: 3, survivorsLost: 1 };
    expect(missionChips(DEMO_DAY.mission, lost)).toEqual([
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
    const r = simulate(DEMO_DAY, [
      { tool: 'spark', row: 7, col: 4 },
      { tool: 'wind', dir: 'E' },
      { tool: 'bulldozer', row: 2, col: 9, orientation: 'h' },
    ]);
    if (!r.ok) throw new Error(r.errors.join('; '));
    const rows = scoreRows(r.stats);
    expect(rows.at(-1)).toEqual({ label: 'MISSION BONUS', points: 50 });
    expect(rows.reduce((sum, row) => sum + row.points, 0)).toBe(r.stats.score);
    expect(rows.some((row) => row.label === '3 x TANKS')).toBe(true);
  });

  it('has no bonus row when the mission fails', () => {
    const r = simulate(DEMO_DAY, [{ tool: 'spark', row: 1, col: 1 }]);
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
    ).toBe('LET GO TO PLACE IT. DRAG OFF THE MAP TO CANCEL.');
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

  it('never asks for a second tap to confirm', () => {
    for (const tool of [
      'spark',
      'meteor',
      'rain',
      'bulldozer',
      'wind',
    ] as const) {
      for (const previewing of [false, true]) {
        const c = coachLine({ tool, previewing, placedCount: 0, canGo: false });
        expect(`${c.title} ${c.detail ?? ''}`).not.toMatch(/AGAIN|CONFIRM/);
      }
    }
    expect(TOOL_DETAIL.meteor).toContain('3X3');
  });

  it('asks for a direction, not a map tap, for wind', () => {
    const wind = coachLine({
      tool: 'wind',
      previewing: false,
      placedCount: 1,
      canGo: false,
    });
    expect(wind.title).toBe('STEP 2: TAP A DIRECTION BELOW.');
  });

  it('says what is missing when something is placed but GO is not ready', () => {
    expect(
      coachLine({ tool: null, previewing: false, placedCount: 1, canGo: false })
        .title
    ).toContain('FIRE STARTER');
  });
});
