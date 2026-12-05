import { createNebulaClient } from '@mtsrc/secret-store-client-internal';
import { db, type Organization } from '@mtsrc/telemetry-export-db';
import os from 'node:os';
import { env } from '../env';

let secretPurpose = 'telemetry_export_destination';

let nebulaClient: ReturnType<typeof createNebulaClient> | null = null;

let getNebulaClient = () => {
  nebulaClient ??= createNebulaClient({
    endpoint: env.nebula.NEBULA_API_URL,
    consumerToken: env.nebula.NEBULA_CONSUMER_TOKEN,
    identifier: os.hostname()
  });

  return nebulaClient;
};

let resolveTenant = async (organization: Organization) => {
  if (!organization.nebulaTenantId) {
    let tenant = await getNebulaClient().tenant.upsert({
      name: organization.name ?? organization.ref,
      identifier: `telemetry-export:organization:${organization.id}`
    });

    organization = await db.organization.update({
      where: { oid: organization.oid },
      data: { nebulaTenantId: tenant.id }
    });
  }

  return { tenantId: organization.nebulaTenantId!, ownerId: organization.id };
};

// Nebula checks the proof on every use, so it is derived only from values that never change for
// the lifetime of the secret.
let proofFor = (destinationId: string, ownerId: string) => ({
  telemetryExportDestinationId: destinationId,
  ownerId
});

let encryptionContextFor = (destinationId: string, ownerId: string) => ({
  telemetryExportDestinationId: destinationId,
  telemetryExportOwnerId: ownerId
});

export let createDestinationSecret = async (d: {
  organization: Organization;
  destinationId: string;
  config: Record<string, unknown>;
}) => {
  let tenant = await resolveTenant(d.organization);

  let secret = await getNebulaClient().secret.create({
    tenantId: tenant.tenantId,
    purpose: secretPurpose,
    secret: JSON.stringify(d.config),
    proof: proofFor(d.destinationId, tenant.ownerId),
    encryptionContext: encryptionContextFor(d.destinationId, tenant.ownerId)
  });

  return secret.id;
};

export let updateDestinationSecret = async (d: {
  organization: Organization;
  destinationId: string;
  nebulaSecretId: string;
  config: Record<string, unknown>;
}) => {
  let tenant = await resolveTenant(d.organization);

  await getNebulaClient().secret.update({
    tenantId: tenant.tenantId,
    secretId: d.nebulaSecretId,
    secret: JSON.stringify(d.config),
    proof: proofFor(d.destinationId, tenant.ownerId),
    encryptionContext: encryptionContextFor(d.destinationId, tenant.ownerId)
  });
};

export let readDestinationSecret = async (d: {
  organization: Organization;
  destinationId: string;
  nebulaSecretId: string;
  note: string;
}) => {
  let tenant = await resolveTenant(d.organization);

  let used = await getNebulaClient().secret.use({
    tenantId: tenant.tenantId,
    secretId: d.nebulaSecretId,
    proof: proofFor(d.destinationId, tenant.ownerId),
    note: d.note
  });

  return JSON.parse(used.plaintext) as Record<string, unknown>;
};

export let disableDestinationSecret = async (d: {
  organization: Organization;
  nebulaSecretId: string;
}) => {
  let tenant = await resolveTenant(d.organization);

  await getNebulaClient().secret.disable({
    tenantId: tenant.tenantId,
    secretId: d.nebulaSecretId
  });
};
