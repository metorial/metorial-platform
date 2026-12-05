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

  let key = `sub/con/integrationInstance/lastUsed/${integrationInstanceOid}`;
  let client = await redis();

  let claimed = await client.set(key, '1', { NX: true, EX: LAST_USED_THROTTLE_SECONDS });
  if (!claimed) return;

  // Raw SQL so recording use does not bump the @updatedAt column.
  try {
    await db.$executeRaw`
      UPDATE "IntegrationInstance"
      SET "lastUsedAt" = ${new Date()}::timestamp
      WHERE "oid" = ${integrationInstanceOid}
    `;
  } catch (error) {
    await client.del(key);
    throw error;
  }
};
