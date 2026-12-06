import { redis } from '@devvit/web/server';
import type { HashStore } from './attempts';

/**
 * The real store, on Devvit Redis. It cannot be tested locally (backend calls only work in a
 * playtest), so it is kept to two one-line calls:
 * - HGET returns the value or undefined.
 * - HSETNX returns 1 if it wrote the field and 0 if the field already existed, atomically.
 * - HDEL returns how many fields it removed.
 */
export const redisStore: HashStore = {
  get: (key, field) => redis.hGet(key, field),
  setIfAbsent: async (key, field, value) =>
    (await redis.hSetNX(key, field, value)) === 1,
  delete: async (key, field) => (await redis.hDel(key, [field])) > 0,
};
