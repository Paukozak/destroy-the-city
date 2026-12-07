import { redis } from '@devvit/web/server';
import type { CommunityStore } from './community';

/**
 * The real store, on Devvit Redis. It cannot be tested locally (backend calls only work in a
 * playtest), so it is kept to two one-line calls:
 * - HGET returns the value or undefined.
 * - HSETNX returns 1 if it wrote the field and 0 if the field already existed, atomically.
 * - HDEL returns how many fields it removed.
 * - HSET writes (replacing) a field. HINCRBY adds to a number and returns the new value.
 * - HGETALL returns every field of a hash as an object (empty for a missing hash).
 * - DEL removes a whole key.
 */
export const redisStore: CommunityStore = {
  get: (key, field) => redis.hGet(key, field),
  setIfAbsent: async (key, field, value) =>
    (await redis.hSetNX(key, field, value)) === 1,
  delete: async (key, field) => (await redis.hDel(key, [field])) > 0,
  set: async (key, field, value) => {
    await redis.hSet(key, { [field]: value });
  },
  increment: (key, field, by) => redis.hIncrBy(key, field, by),
  getAll: (key) => redis.hGetAll(key),
  deleteKey: async (key) => {
    await redis.del(key);
  },
};
