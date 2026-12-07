import { describe, expect, it } from 'vitest';
import { DAY_IDS } from '../../shared/days';
import { DAILY_KEY, createDailyPost, createScheduledPost } from './daily';
import type { HashStore } from './attempts';

function fakeStore() {
  const hashes = new Map<string, Map<string, string>>();
  const h = (k: string) => {
    let m = hashes.get(k);
    if (!m) hashes.set(k, (m = new Map()));
    return m;
  };
  const store: HashStore = {
    get: async (k, f) => h(k).get(f),
    setIfAbsent: async (k, f, v) => {
      if (h(k).has(f)) return false;
      h(k).set(f, v);
      return true;
    },
    delete: async (k, f) => h(k).delete(f),
  };
  return { store, hashes };
}

const NOW = new Date('2026-12-10T13:00:00Z');

describe('createDailyPost', () => {
  it('creates the post for the date, titled with the day', async () => {
    const { store, hashes } = fakeStore();
    const calls: [string, string][] = [];
    const out = await createDailyPost(store, NOW, async (dayId, title) => {
      calls.push([dayId, title]);
      return { id: 't3_a' };
    });
    expect(out).toEqual({ created: true, postId: 't3_a', dayId: DAY_IDS[1] });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[1]).toContain(`Day ${DAY_IDS[1]}`);
    expect(hashes.get(DAILY_KEY)?.get('2026-12-10')).toBe('t3_a');
  });

  it('does not create a second post if it fires twice', async () => {
    const { store } = fakeStore();
    let n = 0;
    const make = async () => ({ id: `t3_${++n}` });
    await createDailyPost(store, NOW, make);
    const second = await createDailyPost(store, NOW, make);
    expect(n).toBe(1);
    expect(second).toEqual({
      created: false,
      postId: 't3_1',
      dayId: DAY_IDS[1],
    });
  });

  it('creates only one post when two runs overlap', async () => {
    const { store } = fakeStore();
    let n = 0;
    const make = async () => {
      await Promise.resolve();
      return { id: `t3_${++n}` };
    };
    const [a, b] = await Promise.all([
      createDailyPost(store, NOW, make),
      createDailyPost(store, NOW, make),
    ]);
    expect(n).toBe(1);
    expect([a.created, b.created].sort()).toEqual([false, true]);
  });

  it('creates a new post on the next date', async () => {
    const { store } = fakeStore();
    let n = 0;
    const make = async () => ({ id: `t3_${++n}` });
    await createDailyPost(store, NOW, make);
    const next = await createDailyPost(
      store,
      new Date('2026-12-11T13:00:00Z'),
      make
    );
    expect(next.created).toBe(true);
    expect(n).toBe(2);
  });

  it('releases the claim when creating fails, so a retry works', async () => {
    const { store, hashes } = fakeStore();
    await expect(
      createDailyPost(store, NOW, async () => {
        throw new Error('reddit down');
      })
    ).rejects.toThrow('reddit down');
    expect(hashes.get(DAILY_KEY)?.has('2026-12-10')).toBe(false);
    const retry = await createDailyPost(store, NOW, async () => ({
      id: 't3_ok',
    }));
    expect(retry.created).toBe(true);
  });
});

describe('createScheduledPost', () => {
  it('before the start date: no post and the guard is untouched', async () => {
    const { store, hashes } = fakeStore();
    let calls = 0;
    const out = await createScheduledPost(
      store,
      new Date('2026-12-08T13:00:00Z'),
      async () => {
        calls++;
        return { id: 't3_x' };
      }
    );
    expect(out).toEqual({ skipped: true, date: '2026-12-08' });
    expect(calls).toBe(0);
    expect(hashes.has(DAILY_KEY)).toBe(false);
  });

  it('on the start date: creates the post', async () => {
    const { store, hashes } = fakeStore();
    const out = await createScheduledPost(
      store,
      new Date('2026-12-09T13:00:00Z'),
      async () => ({ id: 't3_s' })
    );
    expect(out).toEqual({ created: true, postId: 't3_s', dayId: DAY_IDS[0] });
    expect(hashes.get(DAILY_KEY)?.get('2026-12-09')).toBe('t3_s');
  });

  it('the manual path (createDailyPost) still works before the start date', async () => {
    const { store, hashes } = fakeStore();
    const out = await createDailyPost(
      store,
      new Date('2026-12-08T13:00:00Z'),
      async () => ({ id: 't3_m' })
    );
    expect(out.created).toBe(true);
    expect(hashes.get(DAILY_KEY)?.get('2026-12-08')).toBe('t3_m');
  });
});
