type SystemActorDefinition = {
  name: string;
  legacyIds?: string[];
};

let defineSystemActors = <const Actors extends Record<string, SystemActorDefinition>>(
  actors: Actors
) => actors;

export let systemActors = defineSystemActors({
  system: { name: 'Metorial system' },
  metorial_support: {
    name: 'Metorial support',
    legacyIds: ['admin/flags', 'admin/portal']
  },

  organization_creation: { name: 'Organization creation' },
  resource_deletion_tombstone: {
    name: 'Resource deletion',
    legacyIds: ['resource_deletion.tombstone']
  },
  instance_setup: {
    name: 'Instance setup',
    legacyIds: ['instance-setup/admin-membership']
  },
  portal_setup: {
    name: 'Portal setup',
    legacyIds: ['organization/instancePortalSetup']
  },
  portal_member_reconciliation: {
    name: 'Portal member reconciliation',
    legacyIds: ['portal/reconcileOrganizationMembers']
  },

  managed_credentials_sync: {
    name: 'Managed credentials sync',
    legacyIds: ['subspace/managedProviderAuthCredentials']
  },
  ephemeral_session_provisioning: {
    name: 'Ephemeral session provisioning',
    legacyIds: ['subspace/ephemeralManagedSession']
  },
  provider_setup: {
    name: 'Provider setup',
    legacyIds: ['subspace/providerSetupSession']
  },
  provider_oauth_setup: {
    name: 'Provider OAuth setup',
    legacyIds: ['subspace/providerOAuthSetup']
  },
  public_mcp_authorization: {
    name: 'Public MCP authorization',
    legacyIds: ['subspace/publicMcpAuthorization']
  },
  public_mcp_grant: {
    name: 'Public MCP grant',
    legacyIds: ['subspace/publicMcpGrant']
  },
  protoguard_scan: {
    name: 'Protoguard scan',
    legacyIds: ['subspace/protoguard/persistMessageScan']
  },
  connection_handler: {
    name: 'Connection handler',
    legacyIds: ['subspace/connection']
  },
  chat_attachment_cleanup: {
    name: 'Chat attachment cleanup',
    legacyIds: ['chat/attachment/cleanup']
  },
  security_review: {
    name: 'Security review',
    legacyIds: ['security-review']
  },

  skill_import: { name: 'Skill import', legacyIds: ['skill-import'] },
  skill_export: { name: 'Skill export', legacyIds: ['skill-export'] },
  skill_merge_request: { name: 'Skill merge request', legacyIds: ['skill-merge-request'] },
  skill_group_plugin_lifecycle: {
    name: 'Skill group plugin lifecycle',
    legacyIds: ['cargo/skill/lifecycle/skillGroupPlugin']
  },
  skill_destination_storage_migration: {
    name: 'Skill destination storage migration',
    legacyIds: ['cargo/skill/destination/migrate-storage']
  },
  skill_destination_storage_demotion: {
    name: 'Skill destination storage demotion',
    legacyIds: ['cargo/skill/destination/demote-storage']
  },
  store_template_sync: {
    name: 'Store template sync',
    legacyIds: ['store-template-sync']
  },

  consumer_member_provisioning: {
    name: 'Consumer member provisioning',
    legacyIds: ['consumer/createOrganizationMemberConsumer']
  },
  consumer_member_sync: {
    name: 'Consumer member sync',
    legacyIds: ['consumer/syncOrganizationMember']
  },
  consumer_user_reconciliation: {
    name: 'Consumer user reconciliation',
    legacyIds: ['consumer/reconcileUserConsumer']
  },
  consumer_user_sync: {
    name: 'Consumer user sync',
    legacyIds: ['consumer/syncUserConsumer']
  },
  consumer_access_cleanup: {
    name: 'Consumer access cleanup',
    legacyIds: ['consumerAccess/cleanup']
  },
  consumer_access_listing_cleanup: {
    name: 'Consumer access listing cleanup',
    legacyIds: ['consumerAccess/listingCleanup']
  },
  consumer_access_skill_plugin_reconciliation: {
    name: 'Consumer access skill plugin reconciliation',
    legacyIds: ['consumerAccess/reconcileSkillPlugin']
  },
  consumer_access_request_approval: {
    name: 'Consumer access request approval',
    legacyIds: ['consumerAccessRequest/approved']
  },
  consumer_group_cleanup: {
    name: 'Consumer group cleanup',
    legacyIds: ['consumerGroup/archivedCleanup']
  },
  consumer_surface_provisioning: {
    name: 'Consumer surface provisioning',
    legacyIds: ['consumerSurface/ensureInternal']
  },
  consumer_oauth_token_exchange: {
    name: 'Consumer OAuth token exchange',
    legacyIds: ['consumerOAuth/tokenExchange']
  },

  magic_mcp_backing_cleanup: {
    name: 'Magic MCP backing cleanup',
    legacyIds: ['magicMcp/backingCleanup']
  },
  magic_mcp_consumer_profile_cleanup: {
    name: 'Magic MCP consumer profile cleanup',
    legacyIds: ['magicMcp/consumerProfileDeleted']
  },
  magic_mcp_endpoint_access_revocation: {
    name: 'Magic MCP endpoint access revocation',
    legacyIds: ['magicMcp/endpointServerAccessRevoked']
  },

  outpost_registration: {
    name: 'Outpost registration',
    legacyIds: ['outpost_instance_registration']
  },
  outpost_log_retention: {
    name: 'Outpost log retention',
    legacyIds: ['outpost_instance_log_retention']
  },
  outpost_token_key_pair: { name: 'Outpost token key pair' },

  data_export_migration: { name: 'Data export migration' }
});

export type SystemActorKey = keyof typeof systemActors;

export type SystemActorInfo = {
  key: SystemActorKey;
  name: string;
};

let legacyIdToKey = new Map<string, SystemActorKey>();
for (let [key, definition] of Object.entries(systemActors) as [
  SystemActorKey,
  SystemActorDefinition
][]) {
  for (let legacyId of definition.legacyIds ?? []) legacyIdToKey.set(legacyId, key);
}

export let isSystemActorKey = (id: string): id is SystemActorKey =>
  Object.prototype.hasOwnProperty.call(systemActors, id);

export let resolveSystemActor = (id: string | null | undefined): SystemActorInfo => {
  let key = id ? (isSystemActorKey(id) ? id : legacyIdToKey.get(id)) : undefined;
  key ??= 'system';
  return { key, name: systemActors[key].name };
};

export let getLegacySystemActorIds = (): Record<string, SystemActorKey> =>
  Object.fromEntries(legacyIdToKey);
