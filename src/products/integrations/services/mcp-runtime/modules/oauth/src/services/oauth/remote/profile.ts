import { Service } from '@lowerdeck/service';
import type { Prisma, RemoteOAuthConnection } from '@mtsrc/mcp-runtime-db';
import { db, getId } from '@mtsrc/mcp-runtime-db';
import type { OAuthIdentity } from '@mtsrc/mcp-runtime-oauth-utils';

class remoteOAuthConnectionProfileServiceImpl {
  async upsertProfile(d: {
    connection: Pick<RemoteOAuthConnection, 'oid' | 'tenantOid'>;
    identity: OAuthIdentity;
    keepExisting?: boolean;
  }) {
    return await db.remoteOAuthConnectionProfile.upsert({
      where: {
        connectionOid_sub: {
          connectionOid: d.connection.oid,
          sub: d.identity.sub
        }
      },
      update: d.keepExisting
        ? {}
        : {
            source: d.identity.source,
            name: d.identity.name ?? undefined,
            email: d.identity.email ?? undefined,
            imageUrl: d.identity.imageUrl ?? undefined,
            rawProfile: d.identity.rawProfile as Prisma.InputJsonObject,
            lastUsedAt: new Date()
          },
      create: {
        ...getId('remoteOAuthConnectionProfile'),

        connectionOid: d.connection.oid,
        tenantOid: d.connection.tenantOid,

        sub: d.identity.sub,
        source: d.identity.source,
        name: d.identity.name,
        email: d.identity.email,
        imageUrl: d.identity.imageUrl,
        rawProfile: d.identity.rawProfile as Prisma.InputJsonObject
      }
    });
  }
}

export let remoteOAuthConnectionProfileService = Service.create(
  'remoteOAuthConnectionProfile',
  () => new remoteOAuthConnectionProfileServiceImpl()
).build();
