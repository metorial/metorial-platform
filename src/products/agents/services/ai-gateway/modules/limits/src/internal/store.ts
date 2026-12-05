import { env } from '../env';
import { createRedisLimitStore } from '../lib/redisStore';
import type { LimitStore } from '../lib/store';

let store: LimitStore | undefined;

let createRedisClient = () => {
  let url = env.service.REDIS_URL;

  return new Bun.RedisClient(url?.replace('rediss://', 'redis://'), {
    tls: url?.startsWith('rediss://')
  });
};

export let getLimitStore = () => (store ??= createRedisLimitStore(createRedisClient()));
