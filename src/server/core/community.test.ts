import { describe, expect, it } from 'vitest';
import { DAY_IDS, DEMO_DAY, getDay } from '../../shared/days';
import type { Day, Placement } from '../../shared/sim';
import { HEAT_TOOLS } from '../../shared/api';
import { POST_DAY_KEY, registerPostDay, resultsKey } from './attempts';
import {
  STREAKS_KEY,
  everythingKeys,
  resetEverything,
  currentStreak,
  heatFields,
  heatKey,
  loadCommunity,
  resetCommunityDay,
  scoresKey,
  statsKey,
  submitAndRecord,
} from './community';
import type { CommunityStore } from './community';

/** An in-memory store with the same contract as the Redis one. */
function fakeStore() {
  const hashes = new Map<string, Map<string, string>>();
  const hash = (key: string) => {
    let h = hashes.get(key);
    if (h === undefined) {
      h = new Map();
      hashes.set(key, h);
    }
    return h;
  };
  const store: CommunityStore = {
    get: (key, field) => Promise.resolve(hashes.get(key)?.get(field)),
    delete: (key, field) =>
      Promise.resolve(hashes.get(key)?.delete(field) ?? false),
    setIfAbsent: (key, field, value) => {
      const h = hash(key);
      if (h.has(field)) return Promise.resolve(false);
      h.set(field, value);
      return Promise.resolve(true);
    },
    set: (key, field, value) => {
      hash(key).set(field, value);
      return Promise.resolve();
    },
    increment: (key, field, by) => {
      const h = hash(key);
      const next = Number(h.get(field) ?? 0) + by;
      h.set(field, String(next));
      return Promise.resolve(next);
    },
    getAll: (key) => Promise.resolve(Object.fromEntries(hashes.get(key) ?? [])),
    deleteKey: (key) => {
      hashes.delete(key);
      return Promise.resolve();
    },
  };
  return { store, hashes };
}

const WIN: Placement[] = [
  { tool: 'spark', row: 7, col: 4 },
  { tool: 'wind', dir: 'E' },
  { tool: 'bulldozer', row: 2, col: 9, orientation: 'h' },
];
const LOSE: Placement[] = [{ tool: 'spark', row: 1, col: 1 }];
const AT = new Date('2026-12-09T12:00:00Z');
const DAY: Day = DEMO_DAY;

const read = (hashes: Map<string, Map<string, string>>, key: string) =>
  Object.fromEntries(hashes.get(key) ?? []);

describe('counting a first scored attempt', () => {
  it('counts each placed tool on its cell, plus players, passes and the score', async () => {
    const { store, hashes } = fakeStore();
    const out = await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    expect(out.ok && out.fresh).toBe(true);
    expect(read(hashes, heatKey(DAY.id))).toEqual({
      'spark:88': '1', // row 7, col 4
      // Bulldozer, row 2, col 9, horizontal: 3 cells, clipped by nothing (cols 9, 10, 11)
      'bulldozer:33': '1',
      'bulldozer:34': '1',
      'bulldozer:35': '1',
    });
    expect(read(hashes, statsKey(DAY.id))).toEqual({
      players: '1',
      passed: '1',
    });
    const score = out.ok ? out.result.stats.score : -1;
    expect(read(hashes, scoresKey(DAY.id))).toEqual({ [String(score)]: '1' });
  });

  it('does not put Wind on the heatmap (it has no cell)', () => {
    expect(heatFields({ tool: 'wind', dir: 'E' })).toEqual([]);
  });

  it('marks the whole footprint: 3x3 for Meteor and Rain, a line for the Dozer', () => {
    expect(heatFields({ tool: 'meteor', row: 5, col: 5 }).sort()).toEqual(
      [52, 53, 54, 64, 65, 66, 76, 77, 78].map((c) => `meteor:${c}`).sort()
    );
    expect(heatFields({ tool: 'rain', row: 5, col: 5 })).toHaveLength(9);
    expect(
      heatFields({ tool: 'bulldozer', row: 2, col: 9, orientation: 'v' })
    ).toEqual(['bulldozer:33', 'bulldozer:45', 'bulldozer:57']);
    expect(heatFields({ tool: 'spark', row: 7, col: 4 })).toEqual(['spark:88']);
  });

  it('clips Meteor at the board edge and never writes an off-board cell', () => {
    const fields = heatFields({ tool: 'meteor', row: 0, col: 0 });
    expect(fields.sort()).toEqual([
      'meteor:0',
      'meteor:1',
      'meteor:12',
      'meteor:13',
    ]);
  });

  it('counts a player who failed, without a pass', async () => {
    const { store, hashes } = fakeStore();
    await submitAndRecord(store, DAY, 't2_a', LOSE, AT);
    expect(read(hashes, statsKey(DAY.id))).toEqual({ players: '1' });
  });

  it('never counts twice: a repeated submit, a double tap, two parallel requests', async () => {
    const { store, hashes } = fakeStore();
    await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    const again = await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    expect(again.ok && again.fresh).toBe(false);
    // Different placements on the retry change nothing either: the first result stands.
    await submitAndRecord(store, DAY, 't2_a', LOSE, AT);
    const { store: s2, hashes: h2 } = fakeStore();
    await Promise.all([
      submitAndRecord(s2, DAY, 't2_b', WIN, AT),
      submitAndRecord(s2, DAY, 't2_b', WIN, AT),
      submitAndRecord(s2, DAY, 't2_b', WIN, AT),
    ]);
    expect(read(hashes, statsKey(DAY.id))).toEqual({
      players: '1',
      passed: '1',
    });
    expect(read(hashes, heatKey(DAY.id))['spark:88']).toBe('1');
    expect(read(h2, statsKey(DAY.id))).toEqual({ players: '1', passed: '1' });
    expect(read(h2, heatKey(DAY.id))['spark:88']).toBe('1');
  });

  it('counts nothing for a logged-out user or an invalid attempt (practice never reaches here)', async () => {
    const { store, hashes } = fakeStore();
    expect((await submitAndRecord(store, DAY, undefined, WIN, AT)).ok).toBe(
      false
    );
    expect((await submitAndRecord(store, DAY, 't2_a', [], AT)).ok).toBe(false);
    expect(
      (
        await submitAndRecord(
          store,
          DAY,
          't2_a',
          [{ tool: 'wind', dir: 'E' }],
          AT
        )
      ).ok
    ).toBe(false);
    expect(
      (
        await submitAndRecord(
          store,
          DAY,
          't2_a',
          [{ tool: 'spark', row: 99, col: 0 }],
          AT
        )
      ).ok
    ).toBe(false);
    expect([...hashes.keys()]).toEqual([]);
  });
});

describe('the community view', () => {
  it('is closed until the user has a scored result: no spoilers', async () => {
    const { store } = fakeStore();
    await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    expect(await loadCommunity(store, DAY, undefined)).toBeNull();
    expect(await loadCommunity(store, DAY, 't2_new')).toBeNull();
    expect(await loadCommunity(store, DAY, 't2_a')).not.toBeNull();
  });

  it('gives players, passes, your score and the heat per tool', async () => {
    const { store } = fakeStore();
    await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    await submitAndRecord(store, DAY, 't2_b', WIN, AT);
    await submitAndRecord(store, DAY, 't2_c', LOSE, AT);
    const c = await loadCommunity(store, DAY, 't2_a');
    expect(c).not.toBeNull();
    expect(c?.players).toBe(3);
    expect(c?.passed).toBe(2);
    expect(c?.heat.spark[88]).toBe(2);
    expect(c?.heat.spark[13]).toBe(1); // row 1, col 1 (the failed player)
    expect(c?.heat.bulldozer[33]).toBe(2);
    expect(c?.heat.bulldozer[35]).toBe(2); // the far end of the line counts too
    expect(c?.heat.rain.every((n) => n === 0)).toBe(true);
    expect(c?.heat.meteor).toHaveLength(144);
    expect(Object.keys(c?.heat ?? {}).sort()).toEqual([...HEAT_TOOLS].sort());
  });

  it('ranks by strictly lower scores, with ties not counted as beaten', async () => {
    const { store } = fakeStore();
    await submitAndRecord(store, DAY, 't2_low', LOSE, AT); // lower score
    await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    await submitAndRecord(store, DAY, 't2_b', WIN, AT); // tied with a
    await submitAndRecord(store, DAY, 't2_c', WIN, AT); // tied with a
    // 'a' beat only the one lower score, out of 3 others: 33 percent.
    expect((await loadCommunity(store, DAY, 't2_a'))?.beatPercent).toBe(33);
    // The low score beat nobody.
    expect((await loadCommunity(store, DAY, 't2_low'))?.beatPercent).toBe(0);
  });

  it('has no percent when you are the only player', async () => {
    const { store } = fakeStore();
    await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    expect((await loadCommunity(store, DAY, 't2_a'))?.beatPercent).toBeNull();
  });

  it('beats everyone else at the top: 100 percent', async () => {
    const { store } = fakeStore();
    await submitAndRecord(store, DAY, 't2_low', LOSE, AT);
    await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    expect((await loadCommunity(store, DAY, 't2_a'))?.beatPercent).toBe(100);
  });

  it('leaks nothing about other players: no ids, no placements, only counts', async () => {
    const { store } = fakeStore();
    await submitAndRecord(store, DAY, 't2_secret_user', WIN, AT);
    await submitAndRecord(store, DAY, 't2_me', LOSE, AT);
    const c = await loadCommunity(store, DAY, 't2_me');
    const text = JSON.stringify(c);
    expect(text).not.toContain('t2_');
    expect(text).not.toContain('secret');
    expect(text).not.toContain('placements');
    expect(text).not.toContain('orientation');
    expect(Object.keys(c ?? {}).sort()).toEqual([
      'beatPercent',
      'dayId',
      'heat',
      'passed',
      'players',
      'type',
      'yourScore',
    ]);
  });

  it('keeps each day apart', async () => {
    const { store } = fakeStore();
    const other: Day = { ...DAY, id: 'other-day' };
    await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    await submitAndRecord(store, other, 't2_a', WIN, AT);
    await submitAndRecord(store, other, 't2_b', WIN, AT);
    expect((await loadCommunity(store, DAY, 't2_a'))?.players).toBe(1);
    expect((await loadCommunity(store, other, 't2_a'))?.players).toBe(2);
  });
});

describe('the streak, written on the first scored attempt of each day id', () => {
  const dayN = (n: number): Day => ({ ...DAY, id: `streak-day-${n}` });
  const at = (iso: string) => new Date(iso);

  it('grows over consecutive calendar days and is returned with the submit', async () => {
    const { store } = fakeStore();
    const a = await submitAndRecord(
      store,
      dayN(1),
      't2_a',
      WIN,
      at('2026-12-09T08:00:00Z')
    );
    const b = await submitAndRecord(
      store,
      dayN(2),
      't2_a',
      WIN,
      at('2026-12-10T22:00:00Z')
    );
    expect(a.ok && a.streak?.current).toBe(1);
    expect(b.ok && b.streak).toEqual({
      current: 2,
      best: 2,
      last: '2026-12-10',
    });
  });

  it('a gap or a failed mission resets it', async () => {
    const { store } = fakeStore();
    await submitAndRecord(
      store,
      dayN(1),
      't2_a',
      WIN,
      at('2026-12-09T08:00:00Z')
    );
    const gap = await submitAndRecord(
      store,
      dayN(2),
      't2_a',
      WIN,
      at('2026-12-12T08:00:00Z')
    );
    expect(gap.ok && gap.streak?.current).toBe(1);
    const failed = await submitAndRecord(
      store,
      dayN(3),
      't2_a',
      LOSE,
      at('2026-12-13T08:00:00Z')
    );
    expect(failed.ok && failed.streak).toEqual({
      current: 0,
      best: 1,
      last: '2026-12-13',
    });
  });

  it('two different day ids on the same calendar day count once', async () => {
    const { store } = fakeStore();
    await submitAndRecord(
      store,
      dayN(1),
      't2_a',
      WIN,
      at('2026-12-09T08:00:00Z')
    );
    const second = await submitAndRecord(
      store,
      dayN(2),
      't2_a',
      WIN,
      at('2026-12-09T20:00:00Z')
    );
    expect(second.ok && second.streak?.current).toBe(1);
  });

  it('a repeated submit of the same day id does not move it', async () => {
    const { store } = fakeStore();
    await submitAndRecord(
      store,
      dayN(1),
      't2_a',
      WIN,
      at('2026-12-09T08:00:00Z')
    );
    const again = await submitAndRecord(
      store,
      dayN(1),
      't2_a',
      WIN,
      at('2026-12-10T08:00:00Z')
    );
    expect(again.ok && again.fresh).toBe(false);
    expect(again.ok && again.streak?.current).toBe(1);
  });

  it('is per user', async () => {
    const { store, hashes } = fakeStore();
    await submitAndRecord(store, dayN(1), 't2_a', WIN, AT);
    await submitAndRecord(store, dayN(1), 't2_b', LOSE, AT);
    expect(Object.keys(read(hashes, STREAKS_KEY)).sort()).toEqual([
      't2_a',
      't2_b',
    ]);
    expect((await currentStreak(store, 't2_a', AT))?.current).toBe(1);
    expect((await currentStreak(store, 't2_b', AT))?.current).toBe(0);
  });

  it('reads 0 for a streak that went stale, without changing what is stored', async () => {
    const { store, hashes } = fakeStore();
    await submitAndRecord(
      store,
      dayN(1),
      't2_a',
      WIN,
      at('2026-12-09T08:00:00Z')
    );
    const before = read(hashes, STREAKS_KEY);
    expect(
      (await currentStreak(store, 't2_a', at('2026-12-12T08:00:00Z')))?.current
    ).toBe(0);
    expect(read(hashes, STREAKS_KEY)).toEqual(before);
    expect(await currentStreak(store, undefined, AT)).toBeNull();
    expect(await currentStreak(store, 't2_nobody', AT)).toBeNull();
  });

  it('is not written by a rejected attempt', async () => {
    const { store, hashes } = fakeStore();
    await submitAndRecord(store, dayN(1), 't2_a', [], AT);
    expect(hashes.has(STREAKS_KEY)).toBe(false);
    expect(hashes.has(resultsKey(dayN(1).id))).toBe(false);
  });
});

describe('resetCommunityDay', () => {
  const OTHER = { ...DAY, id: '002' } as Day;

  it('wipes heat, stats, scores and all results of that day only', async () => {
    const { store, hashes } = fakeStore();
    await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    await submitAndRecord(store, DAY, 't2_b', LOSE, AT);
    await submitAndRecord(store, OTHER, 't2_a', WIN, AT);

    await resetCommunityDay(store, DAY.id);

    for (const key of [
      heatKey(DAY.id),
      statsKey(DAY.id),
      scoresKey(DAY.id),
      resultsKey(DAY.id),
    ]) {
      expect(hashes.has(key)).toBe(false);
    }
    // Another day and the streaks are untouched.
    expect(hashes.has(resultsKey(OTHER.id))).toBe(true);
    expect(hashes.has(heatKey(OTHER.id))).toBe(true);
    expect(hashes.has(STREAKS_KEY)).toBe(true);
  });

  it('lets everyone play the day again and counts them from zero', async () => {
    const { store } = fakeStore();
    await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    await submitAndRecord(store, DAY, 't2_b', LOSE, AT);
    expect(await loadCommunity(store, DAY, 't2_a')).not.toBeNull();

    await resetCommunityDay(store, DAY.id);
    expect(await loadCommunity(store, DAY, 't2_a')).toBeNull();

    const again = await submitAndRecord(store, DAY, 't2_a', WIN, AT);
    expect(again.ok && again.fresh).toBe(true);
    const community = await loadCommunity(store, DAY, 't2_a');
    expect(community?.players).toBe(1);
  });

  it('is harmless on a day with no data', async () => {
    const { store } = fakeStore();
    await expect(resetCommunityDay(store, DAY.id)).resolves.toBeUndefined();
  });
});

describe('resetEverything', () => {
  const dayOf = (id: string) => getDay(id) as Day;

  it('lists the keys of every day plus the streaks', () => {
    const keys = everythingKeys(DAY_IDS);
    expect(keys).toHaveLength(DAY_IDS.length * 4 + 1);
    for (const id of DAY_IDS) {
      for (const key of [
        heatKey(id),
        statsKey(id),
        scoresKey(id),
        resultsKey(id),
      ]) {
        expect(keys).toContain(key);
      }
    }
    expect(keys).toContain('dtc:streaks');
    // Post metadata and the daily-post guard are NOT part of it.
    expect(keys).not.toContain('dtc:post-day');
    expect(keys).not.toContain('dtc:daily');
  });

  it('wipes every day and the streaks, and keeps post-day and daily', async () => {
    const { store, hashes } = fakeStore();
    for (const id of DAY_IDS) {
      await submitAndRecord(store, dayOf(id), 't2_a', WIN, AT);
      await registerPostDay(store, `t3_${id}`, id);
    }
    expect(hashes.has(STREAKS_KEY)).toBe(true);
    expect(hashes.has(POST_DAY_KEY)).toBe(true);
    await store.set('dtc:daily', '2026-12-10', 't3_x');

    const deleted = await resetEverything(store, DAY_IDS);

    expect(deleted).toEqual(everythingKeys(DAY_IDS));
    for (const key of deleted) expect(hashes.has(key), key).toBe(false);
    expect(deleted).not.toContain(POST_DAY_KEY);
    for (const id of DAY_IDS) {
      expect(hashes.get(POST_DAY_KEY)?.get(`t3_${id}`)).toBe(id);
    }
    expect(hashes.get('dtc:daily')?.get('2026-12-10')).toBe('t3_x');
    expect([...hashes.keys()].sort()).toEqual(['dtc:daily', POST_DAY_KEY]);
  });

  it('leaves keys that are not its own', async () => {
    const { store, hashes } = fakeStore();
    await store.set('dtc:daily', '2026-12-10', 't3_x');
    await resetEverything(store, DAY_IDS);
    expect(hashes.get('dtc:daily')?.get('2026-12-10')).toBe('t3_x');
  });

  it('is harmless on an empty store', async () => {
    const { store } = fakeStore();
    await expect(resetEverything(store, DAY_IDS)).resolves.toHaveLength(
      DAY_IDS.length * 4 + 1
    );
  });
});
