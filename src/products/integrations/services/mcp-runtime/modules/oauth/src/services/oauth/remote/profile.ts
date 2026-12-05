import { Service } from '@lowerdeck/service';
import type {
  RemoteOAuthConnection,
  RemoteOAuthConnectionProfile
} from '@mtsrc/mcp-runtime-db';
import { db, getId, Prisma, withTransaction } from '@mtsrc/mcp-runtime-db';
import type { OAuthIdentity } from '@mtsrc/mcp-runtime-oauth-utils';

class remoteOAuthConnectionProfileServiceImpl {
  async upsertProfile(d: {
    connection: Pick<RemoteOAuthConnection, 'oid' | 'tenantOid'>;
    identity: OAuthIdentity;
    keepExisting?: boolean;
  }) {
    let { oid, id } = getId('remoteOAuthConnectionProfile');
    let { sub, source, name, email, imageUrl, rawProfile } = d.identity;
    let onConflict = d.keepExisting
      ? Prisma.sql`DO NOTHING`
      : Prisma.sql`DO UPDATE SET
          "source" = EXCLUDED."source",
          "name" = COALESCE(EXCLUDED."name", profile."name"),
          "email" = COALESCE(EXCLUDED."email", profile."email"),
          "imageUrl" = COALESCE(EXCLUDED."imageUrl", profile."imageUrl"),
          "rawProfile" = EXCLUDED."rawProfile",
          "lastUsedAt" = CURRENT_TIMESTAMP,
          "updatedAt" = CURRENT_TIMESTAMP`;

    return await withTransaction(
      async db => {
        let [profile] = await db.$queryRaw<RemoteOAuthConnectionProfile[]>`
        INSERT INTO "RemoteOAuthConnectionProfile" AS profile
          ("oid", "id", "connectionOid", "tenantOid", "sub", "source", "name", "email",
           "imageUrl", "rawProfile")
        VALUES
          (${oid}, ${id}, ${d.connection.oid}, ${d.connection.tenantOid}, ${sub},
           ${source}::"RemoteOAuthConnectionProfileSource", ${name}, ${email}, ${imageUrl},
           ${JSON.stringify(rawProfile)}::jsonb)
        ON CONFLICT ("connectionOid", "sub") ${onConflict}
        RETURNING *
      `;

        return (
          profile ??
          (await db.remoteOAuthConnectionProfile.findUniqueOrThrow({
            where: { connectionOid_sub: { connectionOid: d.connection.oid, sub } }
          }))
        );
      },
      { ifExists: true }
    );
  }
}

export let remoteOAuthConnectionProfileService = Service.create(
  'remoteOAuthConnectionProfile',
  () => new remoteOAuthConnectionProfileServiceImpl()
).build();
