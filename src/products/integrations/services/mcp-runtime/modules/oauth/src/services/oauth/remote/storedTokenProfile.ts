import { db, withTransaction } from '@mtsrc/mcp-runtime-db';
import { createEgressContext } from '@mtsrc/mcp-runtime-network';
import { resolveIdTokenIdentity } from '@mtsrc/mcp-runtime-oauth-utils';
import { remoteOAuthConnectionProfileService } from './profile';

export let storedTokenMissingProfileWhere = {
  source: 'oauth' as const,
  idToken: { not: null },
  connectionOid: { not: null },
  connectionProfileOid: null
};

// Tokens issued before profiles existed only carry their id_token. Both the profile backfill and
// on-demand reads resolve them through here, so the result never depends on which runs first.
export let linkStoredTokenProfile = async (d: { authTokenOid: bigint }) => {
  let token = await db.remoteOAuthConnectionAuthToken.findUnique({
    where: { oid: d.authTokenOid },
    include: { config: true, tenant: true }
  });
  if (!token || token.connectionProfileOid || !token.connectionOid || !token.idToken) return;

  // Stored id_tokens are long expired, so their signature is checked as of issuance.
  let identity = await resolveIdTokenIdentity({
    idToken: token.idToken,
    jwksUri: token.config.config?.jwks_uri,
    egress: createEgressContext({ tenant: token.tenant }),
    currentDate: token.createdAt,
    isStoredToken: true
  });
  if (!identity) return;

  let connectionOid = token.connectionOid;

  await withTransaction(async db => {
    let profile = await remoteOAuthConnectionProfileService.upsertProfile({
      connection: { oid: connectionOid, tenantOid: token.tenantOid },
      identity,
      keepExisting: true
    });

    await db.remoteOAuthConnectionAuthToken.updateMany({
      where: { oid: token.oid, connectionProfileOid: null },
      data: { connectionProfileOid: profile.oid }
    });

    await db.remoteOAuthConnectionSetup.updateMany({
      where: { authTokenOid: token.oid, profileOid: null },
      data: { profileOid: profile.oid }
    });
  });
};
