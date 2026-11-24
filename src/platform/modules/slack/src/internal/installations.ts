import { db, type Organization, type SlackInstallation } from '@metorial/db';
import { slackGlobalRepository } from '@metorial/multi-region';
import { decryptBotToken } from '../lib/crypto';
import { getSlackHost, type SlackOrganizationConfig } from '../lib/host';
import { createSlackClient, type SlackClient } from '../lib/slack';

let clientCache = new Map<string, { updatedAt: number; client: SlackClient }>();

export let getInstallationClient = async (installation: SlackInstallation) => {
  let cached = clientCache.get(installation.id);
  if (cached && cached.updatedAt == installation.updatedAt.getTime()) return cached.client;

  let client = createSlackClient(
    await decryptBotToken({
      installationId: installation.id,
      encrypted: installation.encryptedBotToken
    })
  );
  clientCache.set(installation.id, { updatedAt: installation.updatedAt.getTime(), client });

  return client;
};

export let listActiveTeamInstallations = async (d: { slackTeamId: string }) =>
  await db.slackInstallation.findMany({
    where: { slackTeamId: d.slackTeamId, status: 'active' },
    include: { organization: true },
    orderBy: { oid: 'asc' }
  });

/**
 * Every installation in a workspace shares the app's bot user, so any active one can talk
 * to Slack on behalf of the workspace for messages that aren't tied to a specific org.
 */
export let getTeamClient = async (d: { slackTeamId: string }) => {
  let [installation] = await listActiveTeamInstallations(d);
  if (!installation) return null;

  return { installation, client: await getInstallationClient(installation) };
};

export let syncInstallationToGlobal = async (
  installation: SlackInstallation & { organization: Organization }
) => {
  await slackGlobalRepository.upsertInstallationRoute({
    id: installation.id,
    slackTeamId: installation.slackTeamId,
    slackEnterpriseId: installation.slackEnterpriseId,
    organizationId: installation.organization.id,
    active: installation.status == 'active'
  });
};

export type { SlackOrganizationConfig };

export let getSlackOrganizationConfig = async (
  organization: Pick<Organization, 'oid' | 'id'>
): Promise<SlackOrganizationConfig> =>
  await getSlackHost().getOrganizationConfig(organization);
