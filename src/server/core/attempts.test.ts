import { describe, expect, it } from 'vitest';
import { DEMO_DAY, DEMO_DAY_ID, getDay } from '../../shared/days';
import { MAX_SUBMIT_BODY } from '../../shared/api';
import { simulate } from '../../shared/sim';
import type { Day, Placement } from '../../shared/sim';
import {
  POST_DAY_KEY,
  dayForPost,
  loadDay,
  parseSubmitBody,
  readResult,
  dayIdForTarget,
  registerPostDay,
  resetResult,
  resultsKey,
  submitAttempt,
} from './attempts';
import type { HashStore } from './attempts';

/** An in-memory store with the same contract as the Redis one. */
function fakeStore() {
  const hashes = new Map<string, Map<string, string>>();
  const writes: string[] = [];
  const store: HashStore = {
    get: (key, field) => Promise.resolve(hashes.get(key)?.get(field)),
    delete: (key, field) => {
      const hash = hashes.get(key);
      return Promise.resolve(hash?.delete(field) ?? false);
    },
    setIfAbsent: (key, field, value) => {
      // Synchronous check and write, like an atomic HSETNX.
      let hash = hashes.get(key);
      if (hash === undefined) {
        hash = new Map();
        hashes.set(key, hash);
      }
      if (hash.has(field)) return Promise.resolve(false);
      hash.set(field, value);
      writes.push(`${key}/${field}`);
      return Promise.resolve(true);
    },
  };
  return { store, hashes, writes };
}

// The solution family from days.test.ts: Spark at a tank, Wind east, Dozer cutting the path.
const WIN: Placement[] = [
  { tool: 'spark', row: 7, col: 4 },
  { tool: 'wind', dir: 'E' },
  { tool: 'bulldozer', row: 2, col: 9, orientation: 'h' },
];
const SPARK_ONLY: Placement[] = [{ tool: 'spark', row: 1, col: 1 }];

const USER = 't2_alice';
const OTHER = 't2_bob';

describe('the demo day', () => {
  it('is in the catalog, by its own id', () => {
    expect(DEMO_DAY_ID).toBe(DEMO_DAY.id);
    expect(getDay(DEMO_DAY_ID)).toBe(DEMO_DAY);
  });

  it('is not found for an id that is not in the catalog', () => {
    expect(getDay('nope')).toBeUndefined();
    expect(getDay('__proto__')).toBeUndefined();
    expect(getDay('toString')).toBeUndefined();
  });

  it('really wins with the placements these tests use', () => {
    const run = simulate(DEMO_DAY, WIN);
    expect(run.ok && run.stats.mission.passed).toBe(true);
  });
});

describe('which day is a post', () => {
  it('stores the day at creation and reads it back by post id', async () => {
    const { store, hashes } = fakeStore();
    await registerPostDay(store, 't3_a', DEMO_DAY_ID);
    expect(hashes.get(POST_DAY_KEY)?.get('t3_a')).toBe(DEMO_DAY_ID);
    const found = await dayForPost(store, 't3_a');
    expect(found?.day).toBe(DEMO_DAY);
    expect(found?.legacy).toBe(false);
  });

  it('never changes the day of a post that already has one', async () => {
    const { store, hashes } = fakeStore();
    hashes.set(POST_DAY_KEY, new Map([['t3_a', 'some-other-day']]));
    await registerPostDay(store, 't3_a', DEMO_DAY_ID);
    expect(hashes.get(POST_DAY_KEY)?.get('t3_a')).toBe('some-other-day');
  });

  it('refuses to tie a post to a day the catalog does not have', async () => {
    const { store } = fakeStore();
    await expect(registerPostDay(store, 't3_a', 'nope')).rejects.toThrow(
      /catalog/
    );
  });

  it('plays the demo day for a post with no record, and says so', async () => {
    const { store } = fakeStore();
    const found = await dayForPost(store, 't3_old');
    expect(found?.day).toBe(DEMO_DAY);
    expect(found?.legacy).toBe(true);
  });

  it('still plays the demo day for a post made before the catalog (old id)', async () => {
    const { store, hashes } = fakeStore();
    hashes.set(POST_DAY_KEY, new Map([['t3_old', 'demo-day-1']]));
    const found = await dayForPost(store, 't3_old');
    expect(found?.day).toBe(DEMO_DAY);
    expect(found?.day.id).toBe('003');
    // It has a record, so it is not a "no record" post.
    expect(found?.legacy).toBe(false);
  });

  it('has no day when the record names one the catalog lacks', async () => {
    const { store, hashes } = fakeStore();
    hashes.set(POST_DAY_KEY, new Map([['t3_a', 'removed-day']]));
    expect(await dayForPost(store, 't3_a')).toBeNull();
  });
});

describe('submitting an attempt', () => {
  it('scores with the server simulation and stores it', async () => {
    const { store, hashes } = fakeStore();
    const out = await submitAttempt(store, DEMO_DAY, USER, WIN);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.fresh).toBe(true);

    const local = simulate(DEMO_DAY, WIN);
    if (!local.ok) throw new Error('the win must simulate');
    expect(out.result.stats).toEqual(local.stats);
    expect(out.result.stats.mission.passed).toBe(true);
    expect(out.result.stats.score).toBe(local.stats.score);
    expect(out.result.stats.missionBonus).toBe(50);
    expect(out.result.dayId).toBe(DEMO_DAY.id);
    expect(out.result.placements).toEqual(WIN);

    const raw = hashes.get(resultsKey(DEMO_DAY.id))?.get(USER);
    expect(JSON.parse(raw ?? 'null')).toEqual(out.result);
  });

  it('scores a failed mission too, without the bonus', async () => {
    const { store } = fakeStore();
    const out = await submitAttempt(store, DEMO_DAY, USER, SPARK_ONLY);
    expect(out.ok && out.result.stats.mission.passed).toBe(false);
    expect(out.ok && out.result.stats.missionBonus).toBe(0);
  });

  it('never reads a score from the client', async () => {
    const { store } = fakeStore();
    // Extra fields are ignored: not stored, and no field can carry a score in.
    const sneaky = [
      { tool: 'spark', row: 1, col: 1, score: 9999, passed: true },
    ];
    const out = await submitAttempt(store, DEMO_DAY, USER, sneaky);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.result.placements).toEqual([{ tool: 'spark', row: 1, col: 1 }]);
    expect(out.result.stats.score).toBeLessThan(9999);
    expect(out.result.stats.mission.passed).toBe(false);

    const body = parseSubmitBody(
      JSON.stringify({ placements: SPARK_ONLY, score: 9999 })
    );
    expect(body.ok && body.placements).toEqual(SPARK_ONLY);
  });

  it('gives each user their own attempt', async () => {
    const { store } = fakeStore();
    const a = await submitAttempt(store, DEMO_DAY, USER, WIN);
    const b = await submitAttempt(store, DEMO_DAY, OTHER, SPARK_ONLY);
    expect(a.ok && a.fresh).toBe(true);
    expect(b.ok && b.fresh).toBe(true);
    const local = simulate(DEMO_DAY, WIN);
    expect((await readResult(store, DEMO_DAY.id, USER))?.stats.score).toBe(
      local.ok ? local.stats.score : -1
    );
    expect(
      (await readResult(store, DEMO_DAY.id, OTHER))?.stats.mission.passed
    ).toBe(false);
  });

  it('gives each day its own attempt', async () => {
    const { store } = fakeStore();
    const other: Day = { ...DEMO_DAY, id: 'other-day' };
    await submitAttempt(store, DEMO_DAY, USER, SPARK_ONLY);
    const out = await submitAttempt(store, other, USER, WIN);
    expect(out.ok && out.fresh).toBe(true);
  });
});

describe('one scored attempt per user per day', () => {
  it('returns the stored result on a second submit, even with other placements', async () => {
    const { store, writes } = fakeStore();
    const first = await submitAttempt(store, DEMO_DAY, USER, SPARK_ONLY);
    const second = await submitAttempt(store, DEMO_DAY, USER, WIN);
    expect(first.ok && first.fresh).toBe(true);
    expect(second.ok && second.fresh).toBe(false);
    if (!first.ok || !second.ok) return;
    expect(second.result).toEqual(first.result);
    expect(second.result.stats.mission.passed).toBe(false); // the first one, not the win
    expect(writes).toHaveLength(1);
  });

  it('survives a double tap: the same submit twice stores one result', async () => {
    const { store, writes } = fakeStore();
    const first = await submitAttempt(store, DEMO_DAY, USER, WIN);
    const again = await submitAttempt(store, DEMO_DAY, USER, WIN);
    expect(first.ok && first.fresh).toBe(true);
    expect(again.ok && again.fresh).toBe(false);
    expect(again.ok && first.ok && again.result).toEqual(
      first.ok ? first.result : null
    );
    expect(writes).toHaveLength(1);
  });

  it('survives parallel requests: one wins, the others get its result', async () => {
    const { store, writes } = fakeStore();
    const outs = await Promise.all([
      submitAttempt(store, DEMO_DAY, USER, WIN),
      submitAttempt(store, DEMO_DAY, USER, SPARK_ONLY),
      submitAttempt(store, DEMO_DAY, USER, WIN),
      submitAttempt(store, DEMO_DAY, USER, SPARK_ONLY),
    ]);
    expect(writes).toHaveLength(1);
    const results = outs.map((o) => (o.ok ? o.result : null));
    for (const r of results) expect(r).toEqual(results[0]);
    expect(outs.filter((o) => o.ok && o.fresh)).toHaveLength(1);
    // And what is stored is that same result.
    expect(await readResult(store, DEMO_DAY.id, USER)).toEqual(results[0]);
  });

  it('is decided by the atomic write when two requests pass the read together', async () => {
    // Both requests read "nothing stored yet" before either writes. Only the write decides.
    const { store, hashes } = fakeStore();
    const loser: Placement[] = SPARK_ONLY;
    let reads = 0;
    const racy: HashStore = {
      get: async (key, field) => {
        const value = await store.get(key, field);
        // The first read of the results hash always sees an empty hash.
        if (key.startsWith('dtc:results') && reads++ === 0) return undefined;
        return value;
      },
      setIfAbsent: store.setIfAbsent,
      delete: store.delete,
    };
    const winner = await submitAttempt(store, DEMO_DAY, USER, WIN);
    const late = await submitAttempt(racy, DEMO_DAY, USER, loser);
    expect(winner.ok && winner.fresh).toBe(true);
    expect(late.ok).toBe(true);
    if (!late.ok || !winner.ok) return;
    expect(late.fresh).toBe(false);
    expect(late.result).toEqual(winner.result);
    expect(hashes.get(resultsKey(DEMO_DAY.id))?.size).toBe(1);
  });
});

describe('placements the server refuses', () => {
  const refused = async (placements: unknown, pattern?: RegExp) => {
    const { store, writes } = fakeStore();
    const out = await submitAttempt(store, DEMO_DAY, USER, placements);
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(out.reason).toBe('invalid');
    if (pattern) expect(out.errors.join(' ')).toMatch(pattern);
    expect(writes).toHaveLength(0); // a refused attempt costs nothing
  };

  it('refuses a tool that is not in the loadout', async () => {
    // The day has spark, bulldozer, wind: no meteor, no rain.
    await refused(
      [
        { tool: 'meteor', row: 3, col: 3 },
        { tool: 'spark', row: 1, col: 1 },
      ],
      /no more "meteor"/
    );
    await refused([{ tool: 'rain', row: 3, col: 3 }], /rain/);
  });

  it('refuses a tool used more times than the loadout has it', async () => {
    await refused(
      [
        { tool: 'spark', row: 1, col: 1 },
        { tool: 'spark', row: 2, col: 2 },
      ],
      /no more "spark"/
    );
  });

  it('refuses cells outside the board and shapes that do not fit', async () => {
    await refused([{ tool: 'spark', row: 12, col: 0 }], /outside the board/);
    await refused([{ tool: 'spark', row: -1, col: 0 }], /outside the board/);
    await refused(
      [
        { tool: 'spark', row: 1, col: 1 },
        { tool: 'bulldozer', row: 0, col: 10, orientation: 'h' },
      ],
      /does not fit/
    );
  });

  it('refuses fields of the wrong type', async () => {
    await refused([{ tool: 'spark', row: '1', col: 1 }], /integer/);
    await refused([{ tool: 'spark', row: 1.5, col: 1 }], /integer/);
    await refused([{ tool: 'spark', row: null, col: 1 }], /integer/);
    await refused([{ tool: 'wind', dir: 'UP' }], /direction/);
    await refused([{ tool: 'bulldozer', row: 0, col: 0 }], /orientation/);
    await refused([{ tool: 'laser', row: 0, col: 0 }], /unknown tool/);
    await refused([null], /object/);
    await refused(['spark'], /object/);
  });

  it('refuses placements that are not an array', async () => {
    await refused({ tool: 'spark', row: 1, col: 1 }, /array/);
    await refused(null, /array/);
    await refused('spark', /array/);
  });

  it('refuses a run with no fire source', async () => {
    await refused([], /Spark or a Meteor/);
    await refused(
      [
        { tool: 'wind', dir: 'E' },
        { tool: 'bulldozer', row: 2, col: 9, orientation: 'v' },
      ],
      /Spark or a Meteor/
    );
  });

  it('does not use up the attempt when the first one was refused', async () => {
    const { store } = fakeStore();
    const bad = await submitAttempt(store, DEMO_DAY, USER, [
      { tool: 'spark', row: 99, col: 0 },
    ]);
    expect(bad.ok).toBe(false);
    const good = await submitAttempt(store, DEMO_DAY, USER, WIN);
    expect(good.ok && good.fresh).toBe(true);
  });
});

describe('a user who is not logged in', () => {
  it('cannot submit, and nothing is written', async () => {
    const { store, writes } = fakeStore();
    const out = await submitAttempt(store, DEMO_DAY, undefined, WIN);
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(out.reason).toBe('login');
    expect(writes).toHaveLength(0);
  });

  it('can still load the day: practice only, no result', async () => {
    const { store } = fakeStore();
    await submitAttempt(store, DEMO_DAY, USER, WIN);
    const res = await loadDay(store, DEMO_DAY, undefined);
    expect(res).toEqual({
      type: 'day',
      dayId: DEMO_DAY.id,
      canScore: false,
      result: null,
    });
  });
});

describe('loading the day', () => {
  it('says a new user can score and has no result yet', async () => {
    const { store } = fakeStore();
    const res = await loadDay(store, DEMO_DAY, USER);
    expect(res).toEqual({
      type: 'day',
      dayId: DEMO_DAY.id,
      canScore: true,
      result: null,
    });
  });

  it('returns the stored result for a user who already played', async () => {
    const { store } = fakeStore();
    const out = await submitAttempt(store, DEMO_DAY, USER, WIN);
    const res = await loadDay(store, DEMO_DAY, USER);
    expect(res.canScore).toBe(true);
    expect(out.ok && res.result).toEqual(out.ok ? out.result : null);
    // Another user does not see it.
    expect((await loadDay(store, DEMO_DAY, OTHER)).result).toBeNull();
  });

  it('fails loudly on a corrupt record instead of offering a second attempt', async () => {
    const { store, hashes } = fakeStore();
    hashes.set(resultsKey(DEMO_DAY.id), new Map([[USER, '{"oops":1}']]));
    await expect(loadDay(store, DEMO_DAY, USER)).rejects.toThrow(/corrupt/);
    await expect(submitAttempt(store, DEMO_DAY, USER, WIN)).rejects.toThrow(
      /corrupt/
    );
    hashes.set(resultsKey(DEMO_DAY.id), new Map([[USER, 'not json']]));
    await expect(loadDay(store, DEMO_DAY, USER)).rejects.toThrow();
  });
});

describe('the request body', () => {
  it('accepts an object with a placements array', () => {
    const body = parseSubmitBody(JSON.stringify({ placements: WIN }));
    expect(body).toEqual({ ok: true, placements: WIN });
  });

  it('refuses text that is not JSON', () => {
    expect(parseSubmitBody('{nope').ok).toBe(false);
    expect(parseSubmitBody('').ok).toBe(false);
  });

  it('refuses JSON that is not an object with placements', () => {
    for (const text of ['null', '3', '"x"', '[]', '{}', '{"placements":3}']) {
      expect(parseSubmitBody(text).ok).toBe(false);
    }
  });

  it('refuses a body that is too large, before parsing it', () => {
    const big = JSON.stringify({
      placements: [],
      junk: 'x'.repeat(MAX_SUBMIT_BODY),
    });
    const out = parseSubmitBody(big);
    expect(out.ok).toBe(false);
    expect(!out.ok && out.error).toMatch(/too large/);
  });

  it('refuses more placements than a day has tools', () => {
    const many = Array.from({ length: 4 }, () => ({
      tool: 'spark',
      row: 0,
      col: 0,
    }));
    const out = parseSubmitBody(JSON.stringify({ placements: many }));
    expect(out.ok).toBe(false);
  });

  it('keeps a normal submission far below the size limit', () => {
    expect(JSON.stringify({ placements: WIN }).length).toBeLessThan(
      MAX_SUBMIT_BODY / 4
    );
  });
});

describe('resetting my own result (testing aid)', () => {
  it('deletes the result, and the user can then score again', async () => {
    const { store } = fakeStore();
    await submitAttempt(store, DEMO_DAY, USER, SPARK_ONLY);
    expect(await resetResult(store, DEMO_DAY.id, USER)).toBe(true);
    expect(await readResult(store, DEMO_DAY.id, USER)).toBeNull();
    const again = await submitAttempt(store, DEMO_DAY, USER, WIN);
    expect(again.ok && again.fresh).toBe(true);
    expect(again.ok && again.result.stats.mission.passed).toBe(true);
  });

  it('never touches another user, another day, or the post records', async () => {
    const { store, hashes } = fakeStore();
    const otherDay: Day = { ...DEMO_DAY, id: 'other-day' };
    await registerPostDay(store, 't3_a', DEMO_DAY_ID);
    await submitAttempt(store, DEMO_DAY, USER, WIN);
    await submitAttempt(store, DEMO_DAY, OTHER, SPARK_ONLY);
    await submitAttempt(store, otherDay, USER, SPARK_ONLY);

    expect(await resetResult(store, DEMO_DAY.id, USER)).toBe(true);

    expect(await readResult(store, DEMO_DAY.id, OTHER)).not.toBeNull();
    expect(await readResult(store, 'other-day', USER)).not.toBeNull();
    expect(hashes.get(POST_DAY_KEY)?.get('t3_a')).toBe(DEMO_DAY_ID);
    expect(hashes.get(resultsKey(DEMO_DAY.id))?.size).toBe(1);
  });

  it('says false when there was nothing to delete', async () => {
    const { store } = fakeStore();
    expect(await resetResult(store, DEMO_DAY.id, USER)).toBe(false);
  });

  it('does nothing without a logged-in user', async () => {
    const { store, hashes } = fakeStore();
    await submitAttempt(store, DEMO_DAY, USER, WIN);
    expect(await resetResult(store, DEMO_DAY.id, undefined)).toBe(false);
    expect(hashes.get(resultsKey(DEMO_DAY.id))?.size).toBe(1);
  });
});

describe('which day a menu press means', () => {
  it('is the day of the post it was pressed on', async () => {
    const { store, hashes } = fakeStore();
    hashes.set(POST_DAY_KEY, new Map([['t3_a', DEMO_DAY_ID]]));
    expect(await dayIdForTarget(store, 't3_a')).toBe(DEMO_DAY_ID);
  });

  it('is the demo day for a post with no record', async () => {
    const { store } = fakeStore();
    expect(await dayIdForTarget(store, 't3_old')).toBe(DEMO_DAY_ID);
  });

  it('is nothing when the post names a day the catalog lacks', async () => {
    const { store, hashes } = fakeStore();
    hashes.set(POST_DAY_KEY, new Map([['t3_a', 'removed-day']]));
    expect(await dayIdForTarget(store, 't3_a')).toBeNull();
  });

  it('is the demo day from the subreddit menu or an odd id', async () => {
    const { store } = fakeStore();
    expect(await dayIdForTarget(store, 't5_sub')).toBe(DEMO_DAY_ID);
    expect(await dayIdForTarget(store, undefined)).toBe(DEMO_DAY_ID);
    expect(await dayIdForTarget(store, 42)).toBe(DEMO_DAY_ID);
  });
});
