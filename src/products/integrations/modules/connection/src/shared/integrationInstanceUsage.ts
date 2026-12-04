import { createRedisClient } from '@lowerdeck/redis';
import { db } from '@metorial-subspace/db';
import { env } from '../env';

let LAST_USED_THROTTLE_SECONDS = 10 * 60;

let redis = createRedisClient({ redisUrl: env.service.REDIS_URL }).lazy();

export let touchIntegrationInstanceLastUsed = async (d: { sessionProviderOid: bigint }) => {
  let sessionProvider = await db.sessionProvider.findUnique({
    where: { oid: d.sessionProviderOid },
    select: {
      fromTemplateProvider: {
        select: {
          integrationInstanceProvider: { select: { integrationInstanceOid: true } },
          integrationInstanceGroupProvider: {
            select: {
              integrationInstanceProvider: { select: { integrationInstanceOid: true } }
            }
          }
        }
      }
    }
  });

  let templateProvider = sessionProvider?.fromTemplateProvider;
  let integrationInstanceOid =
    templateProvider?.integrationInstanceProvider?.integrationInstanceOid ??
    templateProvider?.integrationInstanceGroupProvider?.integrationInstanceProvider
      .integrationInstanceOid;
  if (!integrationInstanceOid) return;

  let claimed = await (
    await redis()
  ).set(`sub/con/integrationInstance/lastUsed/${integrationInstanceOid}`, '1', {
    NX: true,
    EX: LAST_USED_THROTTLE_SECONDS
  });
  if (!claimed) return;

  await db.integrationInstance.updateMany({
    where: { oid: integrationInstanceOid },
    data: { lastUsedAt: new Date() }
  });
};
