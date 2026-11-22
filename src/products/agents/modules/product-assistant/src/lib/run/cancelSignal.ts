import { createRedisClient } from '@metorial/redis';

let cancelChannel = (requestId: string) => `product-assistant:request:${requestId}:cancel`;

let createClient = async () => await createRedisClient({}).eager();

export let publishAssistantRequestCancel = async (requestId: string) => {
  let redis = await createClient();

  try {
    await redis.publish(cancelChannel(requestId), '1');
  } finally {
    await redis.quit();
  }
};

export let subscribeToAssistantRequestCancel = async (d: {
  requestId: string;
  onCancel: () => void;
}) => {
  let redis = await createClient();
  let subscriber = redis.duplicate();
  await subscriber.connect();

  await subscriber.subscribe(cancelChannel(d.requestId), () => d.onCancel());

  return async () => {
    await subscriber.unsubscribe(cancelChannel(d.requestId));
    await subscriber.quit();
    await redis.quit();
  };
};
