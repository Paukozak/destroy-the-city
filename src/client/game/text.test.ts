import { describe, expect, it } from 'vitest';
import { DEMO_DAY } from '../../shared/days';
import {
  BLAST_RADIUS,
  ELEMENT_RULES,
  ELEMENTS,
  simulate,
} from '../../shared/sim';
import type {
  Cell,
  Element,
  MissionProgress,
  SimStats,
} from '../../shared/sim';
import {
  TOOL_DETAIL,
  coachLine,
  describeCell,
  describeElement,
  happenedLine,
  inspectCoach,
  lightFlames,
  missionTip,
  SCORE_NOTE,
  missionChips,
  missionVerb,
  missionTitle,
  scoreRows,
} from './text';

describe('describeElement', () => {
  it('says how easy an element is to light, and its points', () => {
    expect(describeElement('house')).toBe(
      'HOUSE: LIGHTS WHEN 1 NEIGHBOR BURNS. 2 POINTS.'
    );
    expect(describeElement('tree')).toBe(
      'TREE: LIGHTS WHEN 1 NEIGHBOR BURNS. 1 POINT.'
    );
    expect(describeElement('tower')).toBe(
      'TOWER: HARD TO LIGHT: NEEDS 2 BURNING NEIGHBORS AT ONCE. 5 POINTS.'
    );
    expect(describeElement('hospital')).toContain('HARD TO LIGHT');
  });

  it('says what explosives and the water tower do, in plain words', () => {
    expect(describeElement('tank')).toBe(
      'TANK: EXPLODES AFTER BURNING, LIGHTING THE 8 CELLS AROUND IT.'
    );
    expect(describeElement('depot')).toBe(
      'DEPOT: SURVIVES BLASTS. HUGE EXPLOSION WHEN IT BURNS OUT.'
    );
    expect(describeElement('watertower')).toBe(
      'WATER TOWER: FLOODS THE 8 CELLS AROUND IT AFTER BURNING.'
    );
  });

  it('never shows burn duration or jargon, and stays short', () => {
    for (const e of ELEMENTS) {
      const text = describeElement(e);
      expect(text).not.toMatch(/TICK|TURN|THRESHOLD|IGNIT|SLOW|FAST|BURNS d/i);
      expect(text.length).toBeLessThanOrEqual(70);
    }
  });

  it('never states a number that differs from ELEMENT_RULES', () => {
    for (const e of ELEMENTS as readonly Element[]) {
      const rule = ELEMENT_RULES[e];
      if (!rule.flammable) continue;
      const text = describeElement(e);
      if (rule.effect === 'none') {
        expect(text).toContain(`${rule.value} POINT`);
        if (rule.igniteAt > 1) {
          expect(text).toContain(`NEEDS ${rule.igniteAt} BURNING`);
        } else {
          expect(text).toContain(`LIGHTS WHEN ${rule.igniteAt} NEIGHBOR BURNS`);
        }
      }
      if (rule.effect === 'ring') {
        expect(text).toContain(
          `THE ${(2 * BLAST_RADIUS.ring + 1) ** 2 - 1} CELLS`
        );
      }
    }
  });
});

describe('lightFlames', () => {
  it('is 1 for easy, 2 for hard, 0 for what never burns, straight from the rules', () => {
    for (const e of ELEMENTS as readonly Element[]) {
      const rule = ELEMENT_RULES[e];
      expect(lightFlames(e)).toBe(
        !rule.flammable ? 0 : rule.igniteAt <= 1 ? 1 : 2
      );
    }
    expect(lightFlames('house')).toBe(1);
    expect(lightFlames('tower')).toBe(2);
    expect(lightFlames('hospital')).toBe(2);
    expect(lightFlames('road')).toBe(0);
  });

  it('inspectCoach carries the flames, none for a decoration lot', () => {
    const house: Cell = {
      element: 'house',
      status: 'intact',
      wet: false,
      burnLeft: 0,
    };
    expect(inspectCoach(house).flames).toBe(1);
    expect(inspectCoach({ ...house, element: 'tower' }).flames).toBe(2);
    expect(inspectCoach({ ...house, element: 'empty' }).flames).toBe(0);
  });
});

describe('missionTip', () => {
  it('warns about a protected hard-to-light building', () => {
    expect(missionTip(DEMO_DAY.mission)).toBe(
      'TIP: THE HOSPITAL NEEDS 2 BURNING NEIGHBORS AT ONCE. KEEP IT TO 1 AND IT SURVIVES.'
    );
  });

  it('warns about a hard-to-light target, and says nothing for easy ones', () => {
    expect(
      missionTip({ type: 'destroyCount', element: 'tower', count: 2 })
    ).toBe(
      'TIP: THE TOWER NEEDS 2 BURNING NEIGHBORS AT ONCE. LIGHT 2 AROUND IT.'
    );
    expect(
      missionTip({ type: 'destroyCount', element: 'house', count: 3 })
    ).toBeNull();
    expect(missionTip({ type: 'destroyPercent', percent: 60 })).toBeNull();
  });

  it('the coach shows it on step 1 instead of the day hint', () => {
    const c = coachLine({
      tool: null,
      previewing: false,
      placedCount: 0,
      canGo: false,
      hint: 'HINT',
      tip: 'TIP: X',
    });
    expect(c.detail).toBe('TIP: X');
  });

  it('the result card note is the score line', () => {
    expect(SCORE_NOTE).toBe(
      'SCORE = POINTS FOR EVERYTHING YOU DESTROY. BEAT THE OTHERS.'
    );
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
      'BLOW UP EVERY TANK. SAVE THE HOSPITAL.'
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
      { label: 'TANKS BLOWN UP', value: '1/3', state: 'todo' },
      { label: 'HOSPITAL', value: 'SAFE', state: 'done' },
    ]);
    const lost = { ...base, current: 3, survivorsLost: 1 };
    expect(missionChips(DEMO_DAY.mission, lost)).toEqual([
      { label: 'TANKS BLOWN UP', value: '3/3', state: 'done' },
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

describe('mission method text', () => {
  it('uses DESTROY for any, and the burn verbs for burn missions', () => {
    expect(missionTitle({ type: 'destroyAll', element: 'tank' })).toBe(
      'DESTROY EVERY TANK'
    );
    expect(
      missionTitle({ type: 'destroyAll', element: 'tank', method: 'any' })
    ).toBe('DESTROY EVERY TANK');
    expect(
      missionTitle({ type: 'destroyAll', element: 'tank', method: 'burn' })
    ).toBe('BLOW UP EVERY TANK');
    expect(
      missionTitle({
        type: 'destroyCount',
        element: 'depot',
        count: 2,
        method: 'burn',
      })
    ).toBe('BLOW UP 2 DEPOTS');
    expect(
      missionTitle({
        type: 'destroyCount',
        element: 'house',
        count: 8,
        method: 'burn',
      })
    ).toBe('BURN DOWN 8 HOUSES');
    expect(
      missionTitle({ type: 'destroyPercent', percent: 60, method: 'burn' })
    ).toBe('BURN DOWN 60% OF BUILDINGS');
    expect(
      missionTitle({
        type: 'destroyCountAndSurvive',
        element: 'tower',
        count: 2,
        survive: 'hospital',
        method: 'burn',
      })
    ).toBe('BURN DOWN 2 TOWERS. SAVE THE HOSPITAL.');
  });

  it('picks BLOW UP from the rule data: elements with an explosion effect', () => {
    for (const e of ['tank', 'depot'] as const) {
      expect(
        missionVerb({ type: 'destroyAll', element: e, method: 'burn' }, e)
      ).toBe('BLOW UP');
    }
    for (const e of [
      'house',
      'tree',
      'tower',
      'hospital',
      'watertower',
    ] as const) {
      expect(
        missionVerb({ type: 'destroyAll', element: e, method: 'burn' }, e)
      ).toBe('BURN DOWN');
    }
  });

  it('names what counts on the chips of a burn mission', () => {
    const progress: MissionProgress = {
      type: 'destroyCount',
      current: 1,
      target: 3,
      passed: false,
    };
    expect(
      missionChips(
        { type: 'destroyCount', element: 'house', count: 3, method: 'burn' },
        progress
      )
    ).toEqual([{ label: 'HOUSES BURNED', value: '1/3', state: 'todo' }]);
    expect(
      missionChips(
        { type: 'destroyPercent', percent: 50, method: 'burn' },
        progress
      )[0]?.label
    ).toBe('BUILDINGS BURNED');
    expect(
      missionChips(
        { type: 'destroyCount', element: 'house', count: 3 },
        progress
      )[0]?.label
    ).toBe('HOUSES');
  });
});

describe('happenedLine', () => {
  const stats = (over: Partial<SimStats>): SimStats => ({
    cellsDestroyed: 0,
    demolished: 0,
    destroyedByElement: {},
    buildingsDestroyed: 0,
    buildingsTotal: 5,
    baseScore: 0,
    missionBonus: 0,
    score: 0,
    mission: { type: 'destroyCount', current: 0, target: 1, passed: false },
    ticks: 0,
    capped: false,
    ...over,
  });

  it('says what happened when only demolition happened', () => {
    expect(happenedLine(stats({ cellsDestroyed: 2, demolished: 2 }))).toBe(
      'NO FIRE STARTED. 2 CELLS DEMOLISHED.'
    );
    expect(happenedLine(stats({ cellsDestroyed: 1, demolished: 1 }))).toBe(
      'NO FIRE STARTED. 1 CELL DEMOLISHED.'
    );
  });

  it('mentions the demolition even when a fire burned too', () => {
    expect(
      happenedLine(stats({ cellsDestroyed: 5, demolished: 2, ticks: 3 }))
    ).toBe('2 CELLS DEMOLISHED.');
  });

  it('says smashed for a Meteor with no fire, and nothing for a normal fire', () => {
    expect(happenedLine(stats({ cellsDestroyed: 4 }))).toBe(
      'NO FIRE STARTED. 4 CELLS SMASHED.'
    );
    expect(happenedLine(stats({ cellsDestroyed: 4, ticks: 3 }))).toBeNull();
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
