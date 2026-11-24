import { createRedisClient } from '@metorial/redis';

let getRedis = createRedisClient({}).lazy();

let key = (name: string) => `slack:${name}`;

export let slackRedis = {
  async claim(name: string, ttlSeconds: number) {
    let redis = await getRedis();
    let result = await redis.set(key(name), '1', { EX: ttlSeconds, NX: true });
    return result == 'OK';
  },

  async setJson(name: string, value: unknown, ttlSeconds: number) {
    let redis = await getRedis();
    await redis.set(key(name), JSON.stringify(value), { EX: ttlSeconds });
  },

  async getJson<T>(name: string) {
    let redis = await getRedis();
    let value = await redis.get(key(name));
    return typeof value == 'string' ? (JSON.parse(value) as T) : null;
  },

  async takeJson<T>(name: string) {
    let redis = await getRedis();
    let value = await redis.getDel(key(name));
    return typeof value == 'string' ? (JSON.parse(value) as T) : null;
  },

  async delete(name: string) {
    let redis = await getRedis();
    await redis.del(key(name));
  }
};
