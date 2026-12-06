import { describe, expect, it } from 'vitest';
import { DAY_ONE } from '../../shared/days';
import {
  DEV_LOADOUT,
  buildSubmission,
  canGo,
  createPlanState,
  planReducer,
  previewOf,
  registerTap,
  slotsOf,
} from './state';
import type { PlanAction, PlanState } from './state';

function play(actions: PlanAction[], from?: PlanState): PlanState {
  return actions.reduce(planReducer, from ?? createPlanState(DAY_ONE.loadout));
}

describe('picking tools', () => {
  it('shows the day loadout, each tool once, none placed', () => {
    const s = createPlanState(DAY_ONE.loadout);
    expect(slotsOf(s)).toEqual([
      { tool: 'spark', placed: false },
      { tool: 'bulldozer', placed: false },
      { tool: 'wind', placed: false },
    ]);
  });

  it('selecting a tool, then the same tool again, cancels it', () => {
    const s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'selectTool', tool: 'spark' },
    ]);
    expect(s.tool).toBeNull();
  });

  it('ignores a tool that is not in the loadout', () => {
    const s = play([{ type: 'selectTool', tool: 'meteor' }]);
    expect(s.tool).toBeNull();
  });

  it('switching tools drops the old preview', () => {
    const s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'tapCell', row: 6, col: 3 },
      { type: 'selectTool', tool: 'bulldozer' },
    ]);
    expect(s.tool).toBe('bulldozer');
    expect(previewOf(s)).toBeNull();
  });
});

describe('preview and confirm: tapping any cell of the footprint confirms', () => {
  it('first tap previews, second tap on the same cell confirms', () => {
    let s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'tapCell', row: 6, col: 3 },
    ]);
    expect(previewOf(s)).toEqual({ tool: 'spark', row: 6, col: 3 });
    expect(s.placements).toHaveLength(0);
    s = planReducer(s, { type: 'tapCell', row: 6, col: 3 });
    expect(s.placements).toEqual([{ tool: 'spark', row: 6, col: 3 }]);
    expect(s.tool).toBeNull();
    expect(slotsOf(s)[0]).toEqual({ tool: 'spark', placed: true });
  });

  it('tapping outside the footprint moves the preview', () => {
    const s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'tapCell', row: 6, col: 3 },
      { type: 'tapCell', row: 2, col: 2 },
    ]);
    expect(previewOf(s)).toEqual({ tool: 'spark', row: 2, col: 2 });
    expect(s.placements).toHaveLength(0);
  });

  it('a bulldozer line confirms from ANY of its 3 cells, not only the anchor', () => {
    const base = play([
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'tapCell', row: 4, col: 2 },
    ]);
    expect(previewOf(base)).toEqual({
      tool: 'bulldozer',
      row: 4,
      col: 2,
      orientation: 'h',
    });
    for (const col of [2, 3, 4]) {
      const s = planReducer(base, { type: 'tapCell', row: 4, col });
      expect(s.placements).toHaveLength(1);
    }
    // One cell past the line is outside: it moves the preview instead.
    const moved = planReducer(base, { type: 'tapCell', row: 4, col: 5 });
    expect(moved.placements).toHaveLength(0);
    expect(previewOf(moved)).toMatchObject({ row: 4, col: 5 });
  });

  it('the orientation toggle rotates the preview in place', () => {
    const s = play([
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'tapCell', row: 4, col: 2 },
      { type: 'toggleOrientation' },
    ]);
    expect(previewOf(s)).toEqual({
      tool: 'bulldozer',
      row: 4,
      col: 2,
      orientation: 'v',
    });
  });

  it('moves the anchor at the board edge so the footprint fits', () => {
    const s = play([
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'tapCell', row: 4, col: 11 },
    ]);
    expect(previewOf(s)).toEqual({
      tool: 'bulldozer',
      row: 4,
      col: 9,
      orientation: 'h',
    });
  });

  it('cancel drops the preview and keeps the placements', () => {
    const s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'tapCell', row: 1, col: 1 },
      { type: 'tapCell', row: 1, col: 1 },
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'tapCell', row: 4, col: 2 },
      { type: 'cancel' },
    ]);
    expect(s.tool).toBeNull();
    expect(previewOf(s)).toBeNull();
    expect(s.placements).toHaveLength(1);
  });

  it('cell taps do nothing without a tool', () => {
    const s = play([{ type: 'tapCell', row: 1, col: 1 }]);
    expect(s).toEqual(createPlanState(DAY_ONE.loadout));
  });
});

describe('wind', () => {
  it('tap an arrow to preview, the same arrow again to confirm', () => {
    let s = play([
      { type: 'selectTool', tool: 'wind' },
      { type: 'pickWind', dir: 'E' },
    ]);
    expect(previewOf(s)).toEqual({ tool: 'wind', dir: 'E' });
    expect(s.placements).toHaveLength(0);
    s = planReducer(s, { type: 'pickWind', dir: 'W' });
    expect(previewOf(s)).toEqual({ tool: 'wind', dir: 'W' });
    s = planReducer(s, { type: 'pickWind', dir: 'W' });
    expect(s.placements).toEqual([{ tool: 'wind', dir: 'W' }]);
  });

  it('board taps do not place the wind', () => {
    const s = play([
      { type: 'selectTool', tool: 'wind' },
      { type: 'tapCell', row: 3, col: 3 },
    ]);
    expect(s.placements).toHaveLength(0);
  });
});

describe('undo, clear and each tool once', () => {
  const placed = (): PlanState =>
    play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'tapCell', row: 6, col: 3 },
      { type: 'tapCell', row: 6, col: 3 },
      { type: 'selectTool', tool: 'wind' },
      { type: 'pickWind', dir: 'E' },
      { type: 'pickWind', dir: 'E' },
    ]);

  it('a placed tool cannot be picked again until undone', () => {
    const s = planReducer(placed(), { type: 'selectTool', tool: 'spark' });
    expect(s.tool).toBeNull();
    const undone = planReducer(placed(), { type: 'undo' });
    expect(undone.placements).toEqual([{ tool: 'spark', row: 6, col: 3 }]);
    expect(slotsOf(undone)[2]).toEqual({ tool: 'wind', placed: false });
  });

  it('undo cancels the preview first, then removes placements one by one', () => {
    let s = planReducer(placed(), { type: 'selectTool', tool: 'bulldozer' });
    s = planReducer(s, { type: 'tapCell', row: 2, col: 2 });
    s = planReducer(s, { type: 'undo' });
    expect(s.tool).toBeNull();
    expect(s.placements).toHaveLength(2);
    s = planReducer(s, { type: 'undo' });
    expect(s.placements).toHaveLength(1);
    s = planReducer(s, { type: 'undo' });
    expect(s.placements).toHaveLength(0);
    // Nothing left: undo is harmless.
    expect(planReducer(s, { type: 'undo' }).placements).toHaveLength(0);
  });

  it('clear removes every placement', () => {
    expect(planReducer(placed(), { type: 'clear' }).placements).toEqual([]);
  });
});

describe('Go', () => {
  it('needs at least one fire source placed', () => {
    expect(canGo(createPlanState(DAY_ONE.loadout))).toBe(false);
    const onlyWind = play([
      { type: 'selectTool', tool: 'wind' },
      { type: 'pickWind', dir: 'E' },
      { type: 'pickWind', dir: 'E' },
    ]);
    expect(canGo(onlyWind)).toBe(false);
    const withSpark = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'tapCell', row: 1, col: 1 },
      { type: 'tapCell', row: 1, col: 1 },
    ]);
    expect(canGo(withSpark)).toBe(true);
  });
});

describe('hidden dev mode', () => {
  it('five quick taps toggle it, a slow tap restarts the count', () => {
    let counter = { count: 0, last: 0 };
    const results: boolean[] = [];
    for (const now of [1000, 1200, 1400, 1600, 1800]) {
      const r = registerTap(counter, now);
      counter = r.counter;
      results.push(r.triggered);
    }
    expect(results).toEqual([false, false, false, false, true]);

    counter = { count: 0, last: 0 };
    for (const now of [1000, 1200, 3000, 3200, 3400]) {
      const r = registerTap(counter, now);
      counter = r.counter;
      expect(r.triggered).toBe(false);
    }
  });

  it('gives all five tools and starts clean', () => {
    const withSpark = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'tapCell', row: 1, col: 1 },
      { type: 'tapCell', row: 1, col: 1 },
    ]);
    const dev = planReducer(withSpark, { type: 'toggleDev' });
    expect(dev.dev).toBe(true);
    expect(dev.placements).toEqual([]);
    expect(slotsOf(dev).map((s) => s.tool)).toEqual([...DEV_LOADOUT]);
    const back = planReducer(dev, { type: 'toggleDev' });
    expect(slotsOf(back).map((s) => s.tool)).toEqual([...DAY_ONE.loadout]);
  });

  it('can use Meteor and Rain in dev mode', () => {
    const s = play([
      { type: 'toggleDev' },
      { type: 'selectTool', tool: 'meteor' },
      { type: 'tapCell', row: 11, col: 11 },
      { type: 'tapCell', row: 11, col: 11 },
    ]);
    expect(s.placements).toEqual([{ tool: 'meteor', row: 10, col: 10 }]);
  });

  it('a dev run can never be turned into a submission', () => {
    const dev = play([
      { type: 'toggleDev' },
      { type: 'selectTool', tool: 'spark' },
      { type: 'tapCell', row: 1, col: 1 },
      { type: 'tapCell', row: 1, col: 1 },
    ]);
    expect(dev.placements).toHaveLength(1);
    expect(buildSubmission(dev)).toBeNull();
    const normal = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'tapCell', row: 1, col: 1 },
      { type: 'tapCell', row: 1, col: 1 },
    ]);
    expect(buildSubmission(normal)).toEqual([
      { tool: 'spark', row: 1, col: 1 },
    ]);
  });
});
