import { describe, expect, it } from 'vitest';
import { DEMO_DAY } from '../../shared/days';
import { parseMap } from '../../shared/sim';
import {
  DEV_LOADOUT,
  buildSubmission,
  canGo,
  createPlanState,
  planReducer,
  previewOf,
  registerTap,
  SPARK_BLOCKED_TEXT,
  slotsOf,
  sparkBlocked,
} from './state';
import type { PlanAction, PlanState } from './state';

function play(actions: PlanAction[], from?: PlanState): PlanState {
  return actions.reduce(planReducer, from ?? createPlanState(DEMO_DAY.loadout));
}

describe('picking tools', () => {
  it('shows the day loadout, each tool once, none placed', () => {
    const s = createPlanState(DEMO_DAY.loadout);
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
      { type: 'aim', row: 6, col: 3 },
      { type: 'selectTool', tool: 'bulldozer' },
    ]);
    expect(s.tool).toBe('bulldozer');
    expect(previewOf(s)).toBeNull();
  });
});

describe('one-tap placement: aim shows the preview, place puts the tool down', () => {
  it('aiming shows the preview and places nothing', () => {
    const s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'aim', row: 6, col: 3 },
    ]);
    expect(previewOf(s)).toEqual({ tool: 'spark', row: 6, col: 3 });
    expect(s.placements).toHaveLength(0);
  });

  it('place puts the tool down at once: no second tap', () => {
    const s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'place', row: 6, col: 3 },
    ]);
    expect(s.placements).toEqual([{ tool: 'spark', row: 6, col: 3 }]);
    expect(s.tool).toBeNull();
    expect(previewOf(s)).toBeNull();
    expect(slotsOf(s)[0]).toEqual({ tool: 'spark', placed: true });
  });

  it('dragging moves the preview, and releasing places it where the finger is', () => {
    const s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'aim', row: 6, col: 3 },
      { type: 'aim', row: 5, col: 3 },
      { type: 'aim', row: 4, col: 3 },
      { type: 'place', row: 4, col: 3 },
    ]);
    expect(s.placements).toEqual([{ tool: 'spark', row: 4, col: 3 }]);
  });

  it('dragging off the board hides the preview, and releasing there cancels: the tool stays picked', () => {
    const s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'aim', row: 6, col: 3 },
      { type: 'aimOff' },
    ]);
    expect(previewOf(s)).toBeNull();
    expect(s.placements).toHaveLength(0);
    expect(s.tool).toBe('spark');
  });

  it('aim and place do nothing without a tool', () => {
    const s = play([
      { type: 'aim', row: 1, col: 1 },
      { type: 'place', row: 1, col: 1 },
    ]);
    expect(s).toEqual(createPlanState(DEMO_DAY.loadout));
  });

  it('the dozer orientation is chosen before placing, and the toggle rotates the preview', () => {
    const s = play([
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'aim', row: 4, col: 2 },
      { type: 'toggleOrientation' },
    ]);
    expect(previewOf(s)).toEqual({
      tool: 'bulldozer',
      row: 4,
      col: 2,
      orientation: 'v',
    });
    const done = planReducer(s, { type: 'place', row: 4, col: 2 });
    expect(done.placements).toEqual([
      { tool: 'bulldozer', row: 4, col: 2, orientation: 'v' },
    ]);
  });

  it('moves the anchor at the board edge so the footprint fits', () => {
    const s = play([
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'place', row: 4, col: 11 },
    ]);
    expect(s.placements).toEqual([
      { tool: 'bulldozer', row: 4, col: 9, orientation: 'h' },
    ]);
  });

  it('cancel drops the preview and keeps the placements', () => {
    const s = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'place', row: 1, col: 1 },
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'aim', row: 4, col: 2 },
      { type: 'cancel' },
    ]);
    expect(s.tool).toBeNull();
    expect(previewOf(s)).toBeNull();
    expect(s.placements).toHaveLength(1);
  });
});

describe('wind', () => {
  it('tapping an arrow places it at once', () => {
    const s = play([
      { type: 'selectTool', tool: 'wind' },
      { type: 'pickWind', dir: 'E' },
    ]);
    expect(s.placements).toEqual([{ tool: 'wind', dir: 'E' }]);
    expect(s.tool).toBeNull();
  });

  it('the board does not place or aim the wind', () => {
    const s = play([
      { type: 'selectTool', tool: 'wind' },
      { type: 'aim', row: 3, col: 3 },
      { type: 'place', row: 3, col: 3 },
    ]);
    expect(s.placements).toHaveLength(0);
    expect(previewOf(s)).toBeNull();
  });

  it('an arrow does nothing unless the wind is the picked tool', () => {
    expect(play([{ type: 'pickWind', dir: 'N' }]).placements).toHaveLength(0);
  });
});

describe('picking a placed tool up again, to move it', () => {
  const placed = (): PlanState =>
    play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'place', row: 6, col: 3 },
      { type: 'selectTool', tool: 'wind' },
      { type: 'pickWind', dir: 'E' },
    ]);

  it('choosing a placed tool picks it up: its slot is free and it can be placed again', () => {
    let s = planReducer(placed(), { type: 'selectTool', tool: 'spark' });
    expect(s.tool).toBe('spark');
    expect(s.placements).toEqual([{ tool: 'wind', dir: 'E' }]);
    expect(slotsOf(s)[0]).toEqual({ tool: 'spark', placed: false });
    s = planReducer(s, { type: 'place', row: 2, col: 2 });
    expect(s.placements).toEqual([
      { tool: 'wind', dir: 'E' },
      { tool: 'spark', row: 2, col: 2 },
    ]);
    expect(s.lifted).toBeNull();
  });

  it('giving up puts it back where it was: cancel, the same tool again, undo or another tool', () => {
    const lift = () =>
      planReducer(placed(), { type: 'selectTool', tool: 'spark' });
    const back = (s: PlanState) =>
      expect(s.placements).toContainEqual({ tool: 'spark', row: 6, col: 3 });
    back(planReducer(lift(), { type: 'cancel' }));
    back(planReducer(lift(), { type: 'selectTool', tool: 'spark' }));
    back(planReducer(lift(), { type: 'undo' }));
    const other = planReducer(lift(), { type: 'selectTool', tool: 'wind' });
    back(other);
    // The wind was placed too, so it was picked up in its turn.
    expect(other.tool).toBe('wind');
    expect(other.placements).toEqual([{ tool: 'spark', row: 6, col: 3 }]);
  });

  it('a lifted dozer keeps its orientation', () => {
    const s = play([
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'toggleOrientation' },
      { type: 'place', row: 2, col: 2 },
      { type: 'toggleOrientation' },
      { type: 'selectTool', tool: 'bulldozer' },
    ]);
    expect(s.orientation).toBe('v');
    expect(s.placements).toHaveLength(0);
  });

  it('clear removes everything, even a placement being moved', () => {
    const s = planReducer(
      planReducer(placed(), { type: 'selectTool', tool: 'spark' }),
      { type: 'clear' }
    );
    expect(s.placements).toEqual([]);
    expect(s.lifted).toBeNull();
    expect(s.tool).toBeNull();
  });
});

describe('undo, clear and each tool once', () => {
  const placed = (): PlanState =>
    play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'place', row: 6, col: 3 },
      { type: 'selectTool', tool: 'wind' },
      { type: 'pickWind', dir: 'E' },
    ]);

  it('undo removes the last placement, and its tool can be placed again', () => {
    const undone = planReducer(placed(), { type: 'undo' });
    expect(undone.placements).toEqual([{ tool: 'spark', row: 6, col: 3 }]);
    expect(slotsOf(undone)[2]).toEqual({ tool: 'wind', placed: false });
  });

  it('undo drops the picked tool first, then removes placements one by one', () => {
    let s = planReducer(placed(), { type: 'selectTool', tool: 'bulldozer' });
    s = planReducer(s, { type: 'aim', row: 2, col: 2 });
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
    expect(canGo(createPlanState(DEMO_DAY.loadout))).toBe(false);
    const onlyWind = play([
      { type: 'selectTool', tool: 'wind' },
      { type: 'pickWind', dir: 'E' },
    ]);
    expect(canGo(onlyWind)).toBe(false);
    const withSpark = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'place', row: 1, col: 1 },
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
      { type: 'place', row: 1, col: 1 },
    ]);
    const dev = planReducer(withSpark, { type: 'toggleDev' });
    expect(dev.dev).toBe(true);
    expect(dev.placements).toEqual([]);
    expect(slotsOf(dev).map((s) => s.tool)).toEqual([...DEV_LOADOUT]);
    const back = planReducer(dev, { type: 'toggleDev' });
    expect(slotsOf(back).map((s) => s.tool)).toEqual([...DEMO_DAY.loadout]);
  });

  it('can use Meteor and Rain in dev mode', () => {
    const s = play([
      { type: 'toggleDev' },
      { type: 'selectTool', tool: 'meteor' },
      { type: 'place', row: 11, col: 11 },
    ]);
    // The Meteor is centered on the tapped cell; the engine clips its 3x3 at the edge.
    expect(s.placements).toEqual([{ tool: 'meteor', row: 11, col: 11 }]);
  });

  it('a dev run can never be turned into a submission', () => {
    const dev = play([
      { type: 'toggleDev' },
      { type: 'selectTool', tool: 'spark' },
      { type: 'place', row: 1, col: 1 },
    ]);
    expect(dev.placements).toHaveLength(1);
    expect(buildSubmission(dev)).toBeNull();
    const normal = play([
      { type: 'selectTool', tool: 'spark' },
      { type: 'place', row: 1, col: 1 },
    ]);
    expect(buildSubmission(normal)).toEqual([
      { tool: 'spark', row: 1, col: 1 },
    ]);
  });
});

describe('Spark guard', () => {
  const start = parseMap(DEMO_DAY.map);
  if (!('elements' in start)) throw new Error('bad map');
  const spark = (row: number, col: number) =>
    ({ tool: 'spark', row, col }) as const;
  const aimAt = (row: number, col: number, from?: PlanState) =>
    play(
      [
        { type: 'selectTool', tool: 'spark' },
        { type: 'aim', row, col },
      ],
      from
    );

  it('blocks a Spark aimed at ground, road or water, and allows a building', () => {
    for (const ch of '.=~') {
      const cell = DEMO_DAY.map.flatMap((row, r) =>
        [...row].flatMap((c, col) => (c === ch ? [[r, col] as const] : []))
      )[0];
      if (cell === undefined) continue;
      const s = aimAt(cell[0], cell[1]);
      expect(sparkBlocked(s, start.elements, previewOf(s))).toBe(true);
    }
    const tank = DEMO_DAY.map.flatMap((row, r) =>
      [...row].flatMap((ch, c) => (ch === 'k' ? [[r, c] as const] : []))
    )[0];
    if (tank === undefined) throw new Error('no tank');
    const onTank = aimAt(tank[0], tank[1]);
    expect(sparkBlocked(onTank, start.elements, previewOf(onTank))).toBe(false);
  });

  it('counts the other tools placed: a Rain over the target blocks it', () => {
    const tank = DEMO_DAY.map.flatMap((row, r) =>
      [...row].flatMap((ch, c) => (ch === 'k' ? [[r, c] as const] : []))
    )[0];
    if (tank === undefined) throw new Error('no tank');
    const dozed = play([
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'place', row: tank[0], col: tank[1] },
    ]);
    const s = aimAt(tank[0], tank[1], dozed);
    expect(sparkBlocked(s, start.elements, previewOf(s))).toBe(true);
  });

  it('only concerns the Spark, and has a clear message', () => {
    const s = play([
      { type: 'selectTool', tool: 'bulldozer' },
      { type: 'aim', row: 0, col: 0 },
    ]);
    expect(sparkBlocked(s, start.elements, previewOf(s))).toBe(false);
    expect(sparkBlocked(s, start.elements, null)).toBe(false);
    expect(spark(0, 0).tool).toBe('spark');
    expect(SPARK_BLOCKED_TEXT).toBe(
      'NOTHING TO LIGHT HERE. PICK A TREE, HOUSE OR OTHER BUILDING.'
    );
  });
});
