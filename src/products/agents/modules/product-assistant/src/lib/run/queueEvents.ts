import { createRedisClient } from '@metorial/redis';

let queueChannel = (conversationId: string) =>
  `product-assistant:conversation:${conversationId}:queue`;

let createClient = async () => await createRedisClient({}).eager();

export let publishConversationQueueChanged = async (conversationId: string) => {
  let redis = await createClient();

  try {
    await redis.publish(queueChannel(conversationId), JSON.stringify({ at: Date.now() }));
  } finally {
    await redis.quit();
  }
};

export let listenToConversationQueue = async (d: {
  conversationId: string;
  signal?: AbortSignal;
  onChange: () => void | Promise<void>;
}) => {
  let redis = await createClient();
  let subscriber = redis.duplicate();
  await subscriber.connect();

  let closed = false;
  let close = async () => {
    if (closed) return;
    closed = true;

    await subscriber.unsubscribe(queueChannel(d.conversationId));
    await subscriber.quit();
    await redis.quit();
  };

  await subscriber.subscribe(queueChannel(d.conversationId), () => void d.onChange());

  d.signal?.addEventListener('abort', () => void close(), { once: true });

  return close;
};
