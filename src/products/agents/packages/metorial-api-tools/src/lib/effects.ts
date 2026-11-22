import type { AgentApiEffect } from './types';

export let readOnlyPostOperations = new Set([
  'consumer.session.get',
  'consumer.profile.get',
  'consumer.profile.groups.list',
  'consumers.getMemberConsumer',
  'scm.repos.preview',
  'scm.accounts.preview'
]);

export let destructiveOperations = new Set([
  'management.organization.apiKeys.create',
  'management.organization.apiKeys.rotate',
  'management.organization.apiKeys.reveal',
  'management.organization.oauth.apps.clientSecrets.create',
  'management.organization.oauth.installations.revoke',
  'management.organization.oauth.authorizations.revoke',
  'management.organization.serviceAccounts.clientSecrets.create',
  'management.organization.serviceAccounts.policies.create',
  'management.organization.members.update',
  'management.organization.members.policies.create',
  'management.organization.teams.policies.create',
  'management.organization.accessRoles.create',
  'management.organization.accessPolicies.create',
  'management.organization.invites.create',
  'management.organization.invites.ensureLink',
  'management.organization.invites.update',
  'management.organization.event_destinations.rotate_webhook_secret',
  'management.organization.outposts.access.set',
  'management.organization.outposts.credentials.create',
  'management.organization.outposts.credentials.disable',
  'management.organization.outposts.enable',
  'management.organization.outposts.disable',
  'management.user.update',
  'management.user.delete',
  'chats.messages.create',
  'chats.commands.respond',
  'sandbox.machines.exec',
  'sandbox.machines.access.shell',
  'sandbox.machines.access.files',
  'sandbox.machines.access.ports',
  'sandbox.machines.pause',
  'sandbox.machines.hibernate',
  'sandbox.machines.restart',
  'sandbox.disks.resize',
  'sandbox.imageBuilds.cancel',
  'providerDeployments.create',
  'providerDeployments.authCredentials.create',
  'providerDeployments.authConfigs.exports.create',
  'providerDeployments.setupSessions.emails.create',
  'consumer.providers.deploy',
  'consumer.session.logout',
  'consumer.devices.signOut',
  'consumer.devices.revoke',
  'consumer.devices.telemetryToken.issue',
  'consumer.oauth.authorizations.revoke',
  'consumers.devices.revoke',
  'identities.credentials.create',
  'identities.delegations.create',
  'identities.delegations.revoke',
  'identities.delegationConfigs.create',
  'identities.delegationRequests.approve',
  'identities.delegationRequests.deny',
  'publicMcpServers.grants.revoke',
  'magicMcpTokens.create',
  'skills.mergeRequests.perform',
  'skills.mergeRequests.rollback',
  'skills.publishConsumerSkill',
  'skills.share',
  'portals.consumerInvites.create',
  'portals.access.create',
  'scm.installation.create'
]);

export let destructiveVerbs = new Set([
  'revoke',
  'rotate',
  'reveal',
  'delete',
  'archive',
  'disable',
  'deploy',
  'exec',
  'send',
  'purge',
  'reset',
  'rollback',
  'perform',
  'transfer',
  'hibernate'
]);

export let dashboardReadOperations = new Set([
  'dashboard.usage.timeline',
  'dashboard.instances.usage.timeline',
  'dashboard.instances.usage.summary',
  'dashboard.instances.resourceCounts.get',
  'dashboard.organizations.layouts.list',
  'dashboard.organizations.layouts.get',
  'dashboard.organizations.configure.audit_log_retention.get',
  'dashboard.projects.configure.retention.get',
  'dashboard.projects.configure.data_retention.get',
  'dashboard.projects.configure.auth_config.get',
  'dashboard.projects.configure.ai_analysis.get',
  'dashboard.projects.configure.tool_calling.get',
  'dashboard.projects.configure.integration_naming.get',
  'dashboard.projects.configure.sessionless_mcp.get',
  'dashboard.projects.configure.resource_ownership.get'
]);

export let classifyEffect = (d: {
  method: string;
  sdkPath: string;
  dashboardOnly?: boolean;
}): AgentApiEffect => {
  let method = d.method.toUpperCase();
  let lastSegment = d.sdkPath.split('.').pop() ?? '';

  if (method == 'DELETE') return 'destructive';

  if (d.dashboardOnly) {
    if (method == 'GET' && dashboardReadOperations.has(d.sdkPath)) return 'read';
    return method == 'GET' ? 'write' : 'destructive';
  }

  if (method == 'GET') return 'read';

  if (method == 'POST' || method == 'PUT' || method == 'PATCH') {
    if (destructiveOperations.has(d.sdkPath) || destructiveVerbs.has(lastSegment)) {
      return 'destructive';
    }
    if (method == 'POST' && readOnlyPostOperations.has(d.sdkPath)) return 'read';
    return 'write';
  }

  return 'destructive';
};
