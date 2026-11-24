import { Fabric, type FabricEvents } from '@metorial/fabric';
import { auditTrackerService } from '@metorial/module-audit-tracker';
import { recordAuditEventAfterCommit } from './record';

let installationPayload = (
  installation: FabricEvents['slack.installation.created:after']['installation']
) => ({
  installationId: installation.id,
  slackTeamId: installation.slackTeamId,
  slackTeamName: installation.slackTeamName,
  scopes: installation.scopes
});

let linkPayload = (link: FabricEvents['slack.link.created:after']['link']) => ({
  linkId: link.id,
  surface: link.surface,
  slackTeamId: link.slackTeamId,
  slackUserId: link.slackUserId,
  instanceId: link.instanceId
});

export let recordSlackInstallationCreated = async (
  event: FabricEvents['slack.installation.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'slack_installation',
      'create',
      { payload: installationPayload(event.installation), recordedAt }
    );
  });
};

export let recordSlackInstallationDisconnected = async (
  event: FabricEvents['slack.installation.disconnected:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'slack_installation',
      'delete',
      {
        payload: { ...installationPayload(event.installation), reason: event.reason },
        recordedAt
      }
    );
  });
};

export let recordSlackLinkCreated = async (
  event: FabricEvents['slack.link.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'slack_link', 'create', {
      payload: linkPayload(event.link),
      recordedAt
    });
  });
};

export let recordSlackLinkRevoked = async (
  event: FabricEvents['slack.link.revoked:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'slack_link', 'delete', {
      payload: { ...linkPayload(event.link), reason: event.reason },
      recordedAt
    });
  });
};

Fabric.listen(
  'slack.installation.created:after',
  recordSlackInstallationCreated
);
Fabric.listen(
  'slack.installation.disconnected:after',
  recordSlackInstallationDisconnected
);
Fabric.listen('slack.link.created:after', recordSlackLinkCreated);
Fabric.listen('slack.link.revoked:after', recordSlackLinkRevoked);
