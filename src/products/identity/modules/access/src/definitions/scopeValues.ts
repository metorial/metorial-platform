export let instanceScopes = [
  'instance.file:read' as const,
  'instance.file:write' as const,
  'instance.file_link:read' as const,
  'instance.file_link:write' as const,

  'instance.secret:read' as const,
  'instance.secret:write' as const,

  'instance.assistant:read' as const,
  'instance.assistant:write' as const,
  'instance.assistant.conversation:read' as const,
  'instance.assistant.conversation:write' as const,

  'instance.skill:read' as const,
  'instance.skill:write' as const,
  'instance.skill:manage_access' as const,
  'instance.skill.security_review:dismiss' as const,

  'instance.session:read' as const,
  'instance.session:write' as const,

  'instance.monitor:read' as const,
  'instance.monitor:write' as const,
  'instance.monitor:manage' as const,

  'instance.provider_oauth.connection:read' as const,
  'instance.provider_oauth.connection:write' as const,

  'instance.provider_oauth.session:read' as const,
  'instance.provider_oauth.session:write' as const,

  'instance.provider_oauth.connection.authentication:read' as const,
  'instance.provider_oauth.connection.event:read' as const,
  'instance.provider_oauth.connection.profile:read' as const,

  'instance.provider_oauth.takeout:read' as const,
  'instance.provider_oauth.takeout:write' as const,

  'instance.provider_oauth.takeIn:read' as const,
  'instance.provider_oauth.takeIn:write' as const,

  'instance.custom_server:read' as const,
  'instance.custom_server:write' as const,

  'instance.callback:read' as const,
  'instance.callback:write' as const,

  'instance.network:read' as const,
  'instance.network:write' as const,

  'instance.sandbox:read' as const,
  'instance.sandbox:write' as const,

  'instance.ai_gateway:read' as const,
  'instance.ai_gateway:write' as const,
  'instance.ai_gateway.inference_log:read' as const,
  'instance.ai_gateway.inference_log:write' as const,

  'instance.server.config_vault:read' as const,
  'instance.server.config_vault:write' as const,

  'instance.ssoTenant:read' as const,
  'instance.ssoTenant:write' as const,

  'instance.portal:read' as const,
  'instance.portal:write' as const,

  'instance.portal.access:read' as const,
  'instance.portal.access:write' as const,

  'instance.portal.consumers:read' as const,
  'instance.portal.consumers:write' as const,

  'instance.portal.auth:read' as const,
  'instance.portal.auth:write' as const,

  'instance.portal.server_requests:read' as const,
  'instance.portal.server_requests:write' as const,

  'instance.portal.featured_servers:read' as const,
  'instance.portal.featured_servers:write' as const,

  'instance.provider:read' as const,
  'instance.provider:write' as const,

  'instance.provider.deployment:read' as const,
  'instance.provider.deployment:write' as const,

  'instance.provider.auth:read' as const,
  'instance.provider.auth:write' as const,
  'instance.provider.auth:export' as const,
  'instance.provider.auth:import' as const,

  'instance.provider.session:read' as const,
  'instance.provider.session:write' as const,

  'instance.provider.config:read' as const,
  'instance.provider.config:write' as const,
  'instance.provider.config_vault:read' as const,
  'instance.provider.config_vault:write' as const,
  'instance.provider.public_mcp_server:read' as const,
  'instance.provider.public_mcp_server:write' as const,

  'instance.provider.group:read' as const,
  'instance.provider.group:write' as const,

  'instance.provider.specification:read' as const,
  'instance.provider.category:read' as const,
  'instance.provider.collection:read' as const,
  'instance.provider.listing:read' as const,
  'instance.provider.publisher:read' as const,
  'instance.provider.tool:read' as const,
  'instance.provider.version:read' as const,

  'instance.provider.custom:read' as const,
  'instance.provider.custom:write' as const,
  'instance.provider.custom.version:read' as const,
  'instance.provider.custom.version:write' as const,
  'instance.provider.custom.environment:read' as const,
  'instance.provider.custom.deployment:read' as const,
  'instance.provider.custom.commit:read' as const,
  'instance.provider.custom.commit:write' as const,
  'instance.provider.custom.code:read' as const,
  'instance.provider.custom.code:write' as const,

  'instance.scm.account:read' as const,
  'instance.scm.installation:read' as const,
  'instance.scm.installation:write' as const,
  'instance.scm.repo:read' as const,
  'instance.scm.repo:write' as const,

  'instance.chat:read' as const,
  'instance.chat:write' as const,

  'instance.agent_tracking:read' as const,
  'instance.agent_tracking:write' as const
] satisfies readonly `instance.${string}`[];

export let consumerScopes = [
  'consumer#organization:read' as const,
  'consumer#project:read' as const,
  'consumer#instance:read' as const,
  'consumer#instance.portal:read' as const,
  'consumer#instance.profile:read' as const,

  'consumer#instance.file:read' as const,
  'consumer#instance.file:write' as const,
  'consumer#instance.file_link:read' as const,
  'consumer#instance.file_link:write' as const,
  'consumer#instance.document:read' as const,
  'consumer#instance.document:write' as const,
  'consumer#instance.store:read' as const,
  'consumer#instance.store:write' as const,
  'consumer#instance.store:manage_access' as const,

  'consumer#instance.assistant:read' as const,
  'consumer#instance.assistant:write' as const,
  'consumer#instance.assistant.conversation:read' as const,
  'consumer#instance.assistant.conversation:write' as const,

  'consumer#instance.skill:read' as const,
  'consumer#instance.skill:write' as const,
  'consumer#instance.skill:manage_access' as const,
  'consumer#instance.skill_marketplace:read' as const,
  'consumer#instance.skill_marketplace:write' as const,
  'consumer#instance.skill_plugin:read' as const,
  'consumer#instance.skill_plugin:write' as const,

  'consumer#instance.magic_mcp:read' as const,
  'consumer#instance.magic_mcp:connect' as const,
  'consumer#instance.magic_mcp:write' as const,

  'consumer#instance.operations:read' as const,
  'consumer#instance.identity:read' as const,

  'consumer#instance.device:read' as const,
  'consumer#instance.device:write' as const,

  'consumer#instance.provider_template:read' as const,

  'consumer#instance.oauth_session:read' as const,
  'consumer#instance.oauth_session:write' as const
] satisfies readonly (
  | `consumer#organization:${string}`
  | `consumer#project:${string}`
  | `consumer#instance:${string}`
  | `consumer#instance.${string}`
)[];

let coreScopesRaw = [
  'user:read' as const,
  'user:write' as const,

  'organization:read' as const,
  'organization:write' as const,

  'organization.invite:read' as const,
  'organization.invite:write' as const,

  'organization.project:read' as const,
  'organization.project:write' as const,
  'organization.project:manage' as const,

  'organization.member:read' as const,
  'organization.member:write' as const,

  'organization.instance:read' as const,
  'organization.instance:write' as const,

  'organization.sandbox:read' as const,
  'organization.sandbox:write' as const,

  'organization.audit_log:read' as const,

  'organization.audit_log_stream:read' as const,
  'organization.audit_log_stream:write' as const,
  'organization.telemetry_export:read' as const,
  'organization.telemetry_export:write' as const,

  'organization.event_destination:read' as const,
  'organization.event_destination:write' as const,

  'organization.event:read' as const,

  'organization.event_delivery:read' as const,
  'organization.event_delivery:write' as const,

  'organization.team:read' as const,
  'organization.team:write' as const,

  'organization.api_key:read' as const,
  'organization.api_key:write' as const,
  'organization.api_key:reveal' as const,

  'organization.outpost:read' as const,
  'organization.outpost:write' as const,

  'organization.access_role:read' as const,
  'organization.access_role:write' as const,

  'organization.access_policy:read' as const,
  'organization.access_policy:write' as const,

  'organization.oauth_app:read' as const,
  'organization.oauth_app:write' as const,

  'organization.oauth_installation:read' as const,
  'organization.oauth_installation:write' as const,

  'organization.oauth_authorization:read' as const,
  'organization.oauth_authorization:write' as const,
  'organization.oauth_authorization:authorize' as const,

  // 'organization.machine_access.api_key.organization:read' as const,
  // 'organization.machine_access.api_key.organization:write' as const,
  // 'organization.machine_access.api_key.instance:read' as const,
  // 'organization.machine_access.api_key.instance:write' as const

  ...instanceScopes
] as const satisfies readonly (
  | `organization.${string}`
  | `organization:${string}`
  | `user.${string}`
  | `user:${string}`
  | `instance.${string}`
)[];

let scopeRaw = [...coreScopesRaw, ...consumerScopes] as const satisfies readonly (
  | `organization.${string}`
  | `organization:${string}`
  | `user.${string}`
  | `user:${string}`
  | `instance.${string}`
  | `consumer#organization:${string}`
  | `consumer#project:${string}`
  | `consumer#instance:${string}`
  | `consumer#instance.${string}`
)[];

export type Scope = (typeof scopeRaw)[number];

export let scopes: Scope[] = [...scopeRaw];
export let coreScopes: Scope[] = [...coreScopesRaw];
