import { db, type Organization } from '@mtsrc/ai-gateway-db';
import type { LogDrainSecret } from '@mtsrc/ai-gateway-spec';
import { createNebulaClient } from '@mtsrc/secret-store-client-internal';
import os from 'node:os';
import { env } from '../env';

let secretPurpose = 'ai_gateway_log_drain_secret';

let nebulaClient: ReturnType<typeof createNebulaClient> | null = null;

let getNebulaClient = () => {
  nebulaClient ??= createNebulaClient({
    endpoint: env.nebula.NEBULA_API_URL,
    consumerToken: env.nebula.NEBULA_CONSUMER_TOKEN,
    identifier: os.hostname()
  });

  return nebulaClient;
};

// Shares the tenant identifier with provider connection secrets, so both resolve to one tenant.
let resolveTenant = async (organization: Organization) => {
  if (!organization.nebulaTenantId) {
    let tenant = await getNebulaClient().tenant.upsert({
      name: organization.name ?? organization.ref,
      identifier: `ai-gateway:organization:${organization.id}`
    });

    organization = await db.organization.update({
      where: { oid: organization.oid },
      data: { nebulaTenantId: tenant.id }
    });
  }

  return { tenantId: organization.nebulaTenantId!, ownerId: organization.id };
};

// Nebula checks the proof on every use, so it must be derived only from values that never change
// for the lifetime of the secret.
let proofFor = (drainId: string, ownerId: string) => ({
  aiGatewayLogDrainId: drainId,
  ownerId
});

let encryptionContextFor = (drainId: string, ownerId: string) => ({
  aiGatewayLogDrainId: drainId,
  aiGatewayOwnerId: ownerId
});

export let createDrainSecret = async (d: {
  organization: Organization;
  drainId: string;
  secret: LogDrainSecret;
}) => {
  let tenant = await resolveTenant(d.organization);

  let secret = await getNebulaClient().secret.create({
    tenantId: tenant.tenantId,
    purpose: secretPurpose,
    secret: JSON.stringify(d.secret),
    proof: proofFor(d.drainId, tenant.ownerId),
    encryptionContext: encryptionContextFor(d.drainId, tenant.ownerId)
  });

  return secret.id;
};

export let updateDrainSecret = async (d: {
  organization: Organization;
  drainId: string;
  nebulaSecretId: string;
  secret: LogDrainSecret;
}) => {
  let tenant = await resolveTenant(d.organization);

  await getNebulaClient().secret.update({
    tenantId: tenant.tenantId,
    secretId: d.nebulaSecretId,
    secret: JSON.stringify(d.secret),
    proof: proofFor(d.drainId, tenant.ownerId),
    encryptionContext: encryptionContextFor(d.drainId, tenant.ownerId)
  });
};

export let readDrainSecret = async (d: {
  organization: Organization;
  drainId: string;
  nebulaSecretId: string;
  note: string;
}) => {
  let tenant = await resolveTenant(d.organization);

  let used = await getNebulaClient().secret.use({
    tenantId: tenant.tenantId,
    secretId: d.nebulaSecretId,
    proof: proofFor(d.drainId, tenant.ownerId),
    note: d.note
  });

  return JSON.parse(used.plaintext) as LogDrainSecret;
};

export let disableDrainSecret = async (d: {
  organization: Organization;
  nebulaSecretId: string;
}) => {
  let tenant = await resolveTenant(d.organization);

  await getNebulaClient().secret.disable({
    tenantId: tenant.tenantId,
    secretId: d.nebulaSecretId
  });
};
