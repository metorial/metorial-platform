import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors } from '@lowerdeck/queue';
import { env } from '../env';
import { gatewayTokenService } from '../services/gatewayToken';

let playgroundCleanupCron = createCron(
  {
    name: 'aig/access/playground-cleanup',
    cron: '0 * * * *',
    redisUrl: env.service.REDIS_URL
  },
  async () => {
    await gatewayTokenService.deleteExpiredPlaygroundTokens();
  }
);

export let accessQueueProcessor = combineQueueProcessors([playgroundCleanupCron]);
