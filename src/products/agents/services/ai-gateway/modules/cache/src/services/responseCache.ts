import type { LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  snowflake,
  withTransaction,
  type Instance,
  type Prisma
} from '@mtsrc/ai-gateway-db';
import {
  emptyUsage,
  resolveInstanceSettings,
  type GatewayUsage
} from '@mtsrc/ai-gateway-spec';
import { encodePart, isStoredPart, readParts } from '../lib/codec';
import { createCacheSpool } from '../lib/spool';
import { ensureCacheBucket, getCacheStorage, isMissingObject } from '../lib/store';

let pendingLifetimeMs = 60 * 60_000;
let hitUpdateIntervalMs = 60_000;
let purgePageSize = 500;

export type CacheCommit = {
  sourceLogId: string;
  usage: GatewayUsage;
  billedCostUsd: number;
  model: { id?: string; slug: string; labSlug: string };
};

export type CacheHit = CacheCommit & {
  entryId: string;
  storedAt: Date;
  parts: AsyncGenerator<LanguageModelV4StreamPart, void>;
  release: () => void;
};

export type CacheWriter = {
  push: (part: LanguageModelV4StreamPart) => void;
  commit: (commit: CacheCommit) => Promise<void>;
  discard: () => void;
};

type CacheWrite = {
  instanceId: string;
  tokenId: string;
  keyHash: string;
  ttlSeconds: number;
  refresh: boolean;
};

let disabledWriter: CacheWriter = {
  push: () => {},
  commit: async () => {},
  discard: () => {}
};

let queueGarbage = async (rows: { objectKey: string }[]) => {
  await db.responseCacheGarbage.createMany({
    data: rows.map(({ objectKey }) => ({ oid: snowflake.nextId(), objectKey }))
  });
};

export let retireCacheEntry = async (
  entry: { oid: bigint; objectKey: string },
  where?: Prisma.ResponseCacheEntryWhereInput
) => {
  await withTransaction(async () => {
    let { count } = await db.responseCacheEntry.deleteMany({
      where: { ...where, oid: entry.oid }
    });
    if (count) await queueGarbage([entry]);
  });
};

let reserveCacheEntry = async (d: CacheWrite) => {
  let token = await db.gatewayToken.findFirst({
    where: {
      id: d.tokenId,
      instance: { id: d.instanceId, archivedAt: null, erasingAt: null }
    },
    select: { oid: true, instance: { select: { oid: true, settings: true } } }
  });
  if (!token) return null;

  let settings = resolveInstanceSettings(token.instance.settings);
  if (!settings.caching.enabled || settings.zdrRequired) return null;

  let instanceOid = token.instance.oid;
  let now = new Date();
  let identity = getId('responseCacheEntry');

  try {
    return await withTransaction(async () => {
      let existing = await db.responseCacheEntry.findUnique({
        where: { instanceOid_keyHash: { instanceOid, keyHash: d.keyHash } }
      });

      if (existing) {
        let replace = existing.expiresAt <= now || (d.refresh && existing.status == 'ready');
        if (!replace) return null;

        let { count } = await db.responseCacheEntry.deleteMany({
          where: { oid: existing.oid }
        });
        if (!count) return null;
        await queueGarbage([existing]);
      }

      return await db.responseCacheEntry.create({
        data: {
          ...identity,
          instanceOid,
          tokenOid: token.oid,
          keyHash: d.keyHash,
          objectKey: `${d.instanceId}/${identity.id}.ndjson.gz`,
          expiresAt: new Date(now.getTime() + pendingLifetimeMs),
          sourceLogId: '',
          model: { slug: '', labSlug: '' },
          usage: emptyUsage(),
          billedCostUsd: 0
        }
      });
    });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code == 'P2002') return null;
    throw error;
  }
};

class ResponseCacheServiceImpl {
  async lookup(d: { instanceId: string; keyHash: string }): Promise<CacheHit | null> {
    let storage = getCacheStorage();
    if (!storage) return null;

    let now = new Date();
    let entry = await db.responseCacheEntry.findFirst({
      where: {
        instance: { id: d.instanceId, archivedAt: null, erasingAt: null },
        keyHash: d.keyHash,
        status: 'ready',
        expiresAt: { gt: now }
      }
    });
    if (!entry) return null;

    let body;
    try {
      body = await storage.client.getObjectStream(storage.bucket, entry.objectKey);
    } catch (error) {
      if (!isMissingObject(error)) throw error;

      await retireCacheEntry(entry);
      return null;
    }

    let lastHitCutoff = new Date(now.getTime() - hitUpdateIntervalMs);
    if (!entry.lastHitAt || entry.lastHitAt < lastHitCutoff) {
      void db.responseCacheEntry
        .updateMany({
          where: {
            oid: entry.oid,
            OR: [{ lastHitAt: null }, { lastHitAt: { lt: lastHitCutoff } }]
          },
          data: { lastHitAt: now, hitCount: { increment: 1 } }
        })
        .catch(error => console.warn('[ai-gateway] Could not update cache statistics', error));
    }

    return {
      entryId: entry.id,
      storedAt: entry.createdAt,
      sourceLogId: entry.sourceLogId,
      model: entry.model,
      usage: entry.usage,
      billedCostUsd: entry.billedCostUsd,
      ...readParts(body.stream)
    };
  }

  startWrite(d: CacheWrite): CacheWriter {
    let storage = getCacheStorage();
    if (!storage) return disabledWriter;

    let spool = createCacheSpool();
    let settled = false;
    let discard = () => {
      settled = true;
      try {
        spool.discard();
      } catch (error) {
        console.warn('[ai-gateway] Could not remove a response cache spool', error);
      }
    };

    return {
      push: part => {
        if (settled || !isStoredPart(part)) return;

        try {
          if (!spool.add(encodePart(part))) discard();
        } catch (error) {
          discard();
          console.warn('[ai-gateway] Could not spool a cached response', error);
        }
      },

      commit: async commit => {
        if (settled) return;
        settled = true;

        try {
          await ensureCacheBucket(storage);
          let entry = await reserveCacheEntry(d);
          if (!entry) return;

          try {
            let uploaded = await storage.client.putObject(
              storage.bucket,
              entry.objectKey,
              spool.body(),
              'application/gzip'
            );

            let { count } = await db.responseCacheEntry.updateMany({
              where: { oid: entry.oid, status: 'pending' },
              data: {
                ...commit,
                status: 'ready',
                sizeBytes: uploaded.size,
                expiresAt: new Date(Date.now() + d.ttlSeconds * 1000)
              }
            });

            if (!count) await queueGarbage([entry]);
          } catch (error) {
            await retireCacheEntry(entry);
            throw error;
          }
        } finally {
          discard();
        }
      },

      discard
    };
  }

  async purge(d: { instance: Instance; tokenId?: string }) {
    let instanceOid = d.instance.oid;
    let tokenOid: bigint | undefined;
    if (d.tokenId) {
      let token = await db.gatewayToken.findFirst({
        where: { instanceOid, id: d.tokenId },
        select: { oid: true }
      });
      if (!token) throw new ServiceError(notFoundError('gateway_token'));

      tokenOid = token.oid;
    }

    let cutoff = new Date();
    let purged = 0;
    let cursor: bigint | undefined;

    while (true) {
      let entries = await db.responseCacheEntry.findMany({
        where: { instanceOid, tokenOid, oid: { gt: cursor }, createdAt: { lte: cutoff } },
        orderBy: { oid: 'asc' },
        select: { oid: true, objectKey: true },
        take: purgePageSize
      });
      if (!entries.length) return { purged };

      purged += await withTransaction(async () => {
        let { count } = await db.responseCacheEntry.deleteMany({
          where: { oid: { in: entries.map(entry => entry.oid) } }
        });
        if (count) await queueGarbage(entries);
        return count;
      });

      if (entries.length < purgePageSize) return { purged };

      cursor = entries[entries.length - 1]!.oid;
    }
  }
}

export let responseCacheService = Service.create(
  'responseCacheService',
  () => new ResponseCacheServiceImpl()
).build();
