export let consumerOrganizationReadRoles = ['consumer#organization:read'] as const;
export let consumerProjectReadRoles = ['consumer#project:read'] as const;
export let consumerInstanceReadRoles = ['consumer#instance:read'] as const;
export let consumerPortalReadRoles = ['consumer#instance.portal:read'] as const;
export let consumerProfileReadRoles = ['consumer#instance.profile:read'] as const;
export let consumerFileReadRoles = ['consumer#instance.file:read'] as const;
export let consumerFileWriteRoles = ['consumer#instance.file:write'] as const;
export let consumerFileLinkReadRoles = ['consumer#instance.file_link:read'] as const;
export let consumerFileLinkWriteRoles = ['consumer#instance.file_link:write'] as const;
export let consumerDocumentReadRoles = ['consumer#instance.document:read'] as const;
export let consumerDocumentWriteRoles = ['consumer#instance.document:write'] as const;
export let consumerStoreReadRoles = ['consumer#instance.store:read'] as const;
export let consumerStoreWriteRoles = ['consumer#instance.store:write'] as const;
export let consumerStoreManageAccessRoles = ['consumer#instance.store:manage_access'] as const;
export let consumerAssistantReadRoles = ['consumer#instance.assistant:read'] as const;
export let consumerAssistantWriteRoles = ['consumer#instance.assistant:write'] as const;
export let consumerAssistantConversationReadRoles = [
  'consumer#instance.assistant.conversation:read'
] as const;
export let consumerAssistantConversationWriteRoles = [
  'consumer#instance.assistant.conversation:write'
] as const;
export let consumerAssistantProjectReadRoles = [
  'consumer#instance.assistant.project:read'
] as const;
export let consumerAssistantProjectWriteRoles = [
  'consumer#instance.assistant.project:write'
] as const;
export let consumerSkillReadRoles = ['consumer#instance.skill:read'] as const;
export let consumerSkillWriteRoles = ['consumer#instance.skill:write'] as const;
export let consumerSkillManageAccessRoles = ['consumer#instance.skill:manage_access'] as const;
export let consumerSkillMarketplaceReadRoles = [
  'consumer#instance.skill_marketplace:read'
] as const;
export let consumerSkillMarketplaceWriteRoles = [
  'consumer#instance.skill_marketplace:write'
] as const;
export let consumerSkillPluginReadRoles = ['consumer#instance.skill_plugin:read'] as const;
export let consumerSkillPluginWriteRoles = ['consumer#instance.skill_plugin:write'] as const;
export let consumerMagicMcpReadRoles = ['consumer#instance.magic_mcp:read'] as const;
export let consumerMagicMcpConnectRoles = ['consumer#instance.magic_mcp:connect'] as const;
export let consumerMagicMcpWriteRoles = ['consumer#instance.magic_mcp:write'] as const;
export let consumerOperationsReadRoles = ['consumer#instance.operations:read'] as const;
export let consumerIdentityReadRoles = ['consumer#instance.identity:read'] as const;
export let consumerDeviceReadRoles = ['consumer#instance.device:read'] as const;
export let consumerDeviceWriteRoles = ['consumer#instance.device:write'] as const;
export let consumerProviderTemplateReadRoles = [
  'consumer#instance.provider_template:read'
] as const;

export let consumerFileAccessRoles = [
  ...consumerFileReadRoles,
  ...consumerFileWriteRoles
] as const;
export let consumerFileLinkAccessRoles = [
  ...consumerFileLinkReadRoles,
  ...consumerFileLinkWriteRoles
] as const;
export let consumerDocumentAccessRoles = [
  ...consumerDocumentReadRoles,
  ...consumerDocumentWriteRoles
] as const;
export let consumerStoreAccessRoles = [
  ...consumerStoreReadRoles,
  ...consumerStoreWriteRoles,
  ...consumerStoreManageAccessRoles
] as const;
export let consumerAssistantAccessRoles = [
  ...consumerAssistantReadRoles,
  ...consumerAssistantWriteRoles
] as const;
export let consumerAssistantConversationAccessRoles = [
  ...consumerAssistantConversationReadRoles,
  ...consumerAssistantConversationWriteRoles
] as const;
export let consumerSkillAccessRoles = [
  ...consumerSkillReadRoles,
  ...consumerSkillWriteRoles,
  ...consumerSkillManageAccessRoles
] as const;
export let consumerSkillMarketplaceAccessRoles = [
  ...consumerSkillMarketplaceReadRoles,
  ...consumerSkillMarketplaceWriteRoles
] as const;
export let consumerSkillPluginAccessRoles = [
  ...consumerSkillPluginReadRoles,
  ...consumerSkillPluginWriteRoles
] as const;
export let consumerMagicMcpAccessRoles = [
  ...consumerMagicMcpReadRoles,
  ...consumerMagicMcpConnectRoles,
  ...consumerMagicMcpWriteRoles
] as const;
