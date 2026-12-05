import type {
  SessionDataRetentionLevel as ProjectDataRetentionLevel,
  CustomProvider as SubspaceCustomProvider,
  CustomProviderCommit as SubspaceCustomProviderCommit,
  CustomProviderVersion as SubspaceCustomProviderVersion,
  Firewall as SubspaceFirewall,
  Integration as SubspaceIntegration,
  IntegrationFirewallAssignment as SubspaceIntegrationFirewallAssignment,
  IntegrationInstance as SubspaceIntegrationInstance,
  IntegrationSetupSession as SubspaceIntegrationSetupSession,
  NetworkPolicy as SubspaceNetworkPolicy,
  ProviderAuthConfig as SubspaceProviderAuthConfig,
  ProviderAuthCredentials as SubspaceProviderAuthCredentials,
  ProviderAuthExport as SubspaceProviderAuthExport,
  ProviderAuthImport as SubspaceProviderAuthImport,
  ProviderConfig as SubspaceProviderConfig,
  ProviderConfigVault as SubspaceProviderConfigVault,
  ProviderDeployment as SubspaceProviderDeployment,
  ProviderListingGroup as SubspaceProviderListingGroup,
  ProviderSetupSession as SubspaceProviderSetupSession,
  ProviderSetupSessionEmail as SubspaceProviderSetupSessionEmail,
  PublicMcpServer as SubspacePublicMcpServer,
  PublicMcpServerGrant as SubspacePublicMcpServerGrant,
  Session as SubspaceSession,
  SessionProvider as SubspaceSessionProvider,
  SessionTemplate as SubspaceSessionTemplate,
  SessionTemplateProvider as SubspaceSessionTemplateProvider,
  ToolCall as SubspaceToolCall
} from '@metorial-subspace/db';
import type { AuditScope } from '@metorial/audit-scope';
import { Context } from '@metorial/context';
import {
  AccessPolicy,
  AccessPolicyAssignment,
  AccessPolicyInstance,
  AccessPolicyProject,
  AccessPolicyRole,
  AccessRole,
  AgentTrackingContentMode,
  AgentTrackingIngestSource,
  AgentTrackingIngestToken,
  AgentTrackingView,
  AiToolPolicy,
  ApiKey,
  AuditLogStream,
  Consumer,
  ConsumerAccess,
  ConsumerAccessListing,
  ConsumerAccessRequest,
  ConsumerDevice,
  ConsumerDeviceClient,
  ConsumerDeviceSettings,
  ConsumerGroup,
  ConsumerInvite,
  ConsumerProfile,
  ConsumerProfileGroup,
  ConsumerSession,
  ConsumerSurface,
  Document,
  DocumentComment,
  DocumentCommentThread,
  EventDeliveryIntent,
  EventDestination,
  EventDestinationListener,
  File,
  FileUpload,
  Instance,
  InstanceConsumer,
  MachineAccess,
  MagicMcpEndpoint,
  MagicMcpGroup,
  MagicMcpServer,
  MagicMcpToken,
  McpClientType,
  OAuthApplication,
  OAuthApplicationClientSecret,
  OAuthApplicationSubjectType,
  OAuthAuthorization,
  OAuthInstallation,
  OAuthSubjectType,
  OAuthToken,
  Organization,
  ResourceDeletionSource,
  OrganizationActor,
  OrganizationConfig,
  OrganizationInvite,
  OrganizationInviteJoin,
  OrganizationLayout,
  OrganizationMember,
  Outpost,
  OutpostAccess,
  OutpostCredential,
  OutpostInstance,
  OutpostInstanceService,
  OutpostTokenKeyPair,
  Portal,
  Project,
  ProjectBrand,
  ProviderTemplate,
  Sandbox,
  SandboxTenant,
  ServiceAccount,
  ServiceAccountCredential,
  Skill,
  SkillDestination,
  SkillDestinationSync,
  SkillGroup,
  SkillMarketplace,
  SkillPlugin,
  SkillTemplate,
  Store,
  StoreItem,
  SystemEvent,
  Team,
  TeamMember,
  TeamProject,
  User,
  UserSession,
  WebhookDestination,
  Workspace,
  WorkspaceGroup,
  WorkspaceGroupAssignment,
  WorkspaceInvite,
  WorkspacePolicy,
  WorkspacePolicyAssignment,
  WorkspaceProfile
} from '@metorial/db';
import type {
  OAuthAuthorizationRequestWithRelations,
  SecretVerification
} from '@metorial/module-machine-access';

export type MachineAccessInput =
  | {
      type: 'organization_management';
      organization: Organization;
      auditScope: AuditScope;
    }
  | {
      type: 'instance_secret' | 'instance_publishable';
      organization: Organization;
      instance: Instance;
      auditScope: AuditScope;
    }
  | {
      type: 'instance_consumer';
      organization: Organization;
      consumerProfile: ConsumerProfile;
      auditScope: AuditScope;
    };

export type OAuthApplicationCreateInput = {
  status?: 'active' | 'archived';
  type: 'user_facing' | 'server_side' | 'cli_auth' | 'internal';
  accessLevel: 'organization' | 'global';
  subjectType?: OAuthApplicationSubjectType;
  systemIdentifier?: string | null;
  allowClientSecretlessTokenExchange?: boolean;
  name: string;
  description?: string | null;
  websiteUrl?: string;
  privacyPolicyUrl?: string;
  termsOfServiceUrl?: string;
  redirectUris?: string[];
  scopes: string[];
  image?: PrismaJson.EntityImage;
};

export type OAuthApplicationUpdateInput = {
  accessLevel?: 'organization' | 'global';
  allowClientSecretlessTokenExchange?: boolean;
  name?: string;
  description?: string | null;
  websiteUrl?: string | null;
  privacyPolicyUrl?: string | null;
  termsOfServiceUrl?: string | null;
  redirectUris?: string[];
  scopes?: string[];
  image?: PrismaJson.EntityImage;
};

export type ServiceAccountCreateInput = {
  name: string;
  description?: string;
  scopes: string[];
};

export type ServiceAccountUpdateInput = {
  name?: string;
  description?: string | null;
  scopes?: string[];
};

export type ProviderEventBase = {
  instance: Instance;
  organizationActor?: OrganizationActor;
  input?: Record<string, any>;
  auditScope?: AuditScope;
};

export type SecurityReviewRunEvent = {
  reviewId: string;
  revisionId: string;
  runId: string;
  model: string;
  thoroughness: string;
  maxCostMicros: number;
};

export type OutpostRequestedService = {
  id: string;
  version?: string;
  capabilities?: Record<string, any>;
};

export type AuditSubspaceProviderAuthConfig = SubspaceProviderAuthConfig & {
  provider: { id: string; name: string };
  authMethod: { id: string; key: string; name: string; type: string };
  deployment?: { id: string } | null;
};

export type AuditSubspaceProviderAuthCredentials = SubspaceProviderAuthCredentials & {
  provider: { id: string; name: string };
};

export type AuditSubspaceProviderConfig = SubspaceProviderConfig & {
  provider: { id: string; name: string };
  deployment?: { id: string } | null;
};

export type AuditSubspaceProviderConfigVault = SubspaceProviderConfigVault;

export type AuditSubspaceProviderDeployment = SubspaceProviderDeployment & {
  provider: { id: string; name: string };
};

export type AuditSubspaceProviderSetupSession = SubspaceProviderSetupSession & {
  provider?: { id: string; name: string } | null;
};

export type AuditSubspaceProviderSetupSessionEmail = SubspaceProviderSetupSessionEmail;

export type AuditSubspacePublicMcpServer = SubspacePublicMcpServer & {
  provider: { id: string; name: string };
  deployment: { id: string };
};

export type AuditSubspacePublicMcpServerGrant = SubspacePublicMcpServerGrant & {
  publicMcpServer: { id: string; slug: string };
  client: { id: string; clientId: string; clientName: string | null };
};

export type AuditSubspaceCallback = {
  id: string;
  status: string;
  name: string;
  description: string | null;
  integration: { id: string };
  integrationProvider: { id: string };
  provider: { id: string; name: string };
};

export type AuditSubspaceWebhookRegistration = {
  id: string;
  status: string;
  name: string;
  description: string | null;
  metadata: unknown;
  purpose: string;
  isSetupComplete: boolean;
  provider: { id: string; name: string };
  authCredentialsId: string | null;
  archivedAt: Date | null;
};

export type AuditSubspaceProviderAuthExport = SubspaceProviderAuthExport & {
  authConfig: { id: string; provider: { id: string; name: string } };
};

export type AuditSubspaceProviderAuthImport = SubspaceProviderAuthImport & {
  authConfig: { id: string; provider: { id: string; name: string } };
};

export type AuditSubspaceSessionProvider = SubspaceSessionProvider & {
  session: { id: string };
  provider: { id: string; name: string };
  deployment?: { id: string } | null;
  config?: { id: string } | null;
  authConfig?: { id: string } | null;
};

export type AuditSubspaceSession = SubspaceSession & {
  identity?: { id: string } | null;
  identityActor?: { id: string } | null;
  providers?: AuditSubspaceSessionProvider[];
};

export type AuditSubspaceSessionTemplateProvider = SubspaceSessionTemplateProvider & {
  sessionTemplate: { id: string };
  provider: { id: string; name: string };
  deployment?: { id: string } | null;
  config?: { id: string } | null;
  authConfig?: { id: string } | null;
};

export type AuditSubspaceSessionTemplate = SubspaceSessionTemplate & {
  identity?: { id: string } | null;
  identityActor?: { id: string } | null;
  integrationInstance?: { id: string } | null;
  integrationInstanceGroup?: { id: string } | null;
  providers?: AuditSubspaceSessionTemplateProvider[];
};

export type AuditSubspaceIntegration = SubspaceIntegration & {
  currentVersion?: { id: string } | null;
};

export type AuditSubspaceIntegrationInstance = SubspaceIntegrationInstance & {
  integration: { id: string; name: string };
  identity?: { id: string } | null;
  identityActor?: { id: string } | null;
};

export type AuditSubspaceFirewall = SubspaceFirewall & {
  internetGateway: { id: string; name: string };
  networkPolicyLinks?: {
    position: number;
    networkPolicy: { id: string; name: string };
  }[];
};

export type AuditSubspaceIntegrationFirewallAssignment =
  SubspaceIntegrationFirewallAssignment & {
    firewall: { id: string; slug: string; name: string };
    enclave?: { id: string; slug: string; name: string } | null;
    provider?: { id: string; name: string } | null;
    internetGateway?: { id: string; name: string } | null;
  };

export type AuditSubspaceNetworkPolicy = SubspaceNetworkPolicy & {
  currentVersion?: { id: string; version: number; rules: unknown } | null;
};

export type AuditSubspaceCustomProvider = SubspaceCustomProvider & {
  provider?: { id: string; name: string } | null;
};

export type AuditSubspaceCustomProviderVersion = SubspaceCustomProviderVersion & {
  customProvider: { id: string; name: string };
};

export type AuditSubspaceCustomProviderCommit = SubspaceCustomProviderCommit & {
  customProvider: { id: string; name: string };
  toEnvironment?: { id: string; branchName: string | null } | null;
  fromEnvironment?: { id: string; branchName: string | null } | null;
};

export type AuditSubspaceScmRepo = {
  id: string;
  provider: string;
  name: string;
  identifier: string;
  externalId: string;
  externalName: string;
  externalOwner: string;
  externalUrl: string;
  externalIsPrivate: boolean;
  defaultBranch: string;
};

export type AuditSubspaceCodeBucketFile = {
  bucket: { id: string };
  filename: string;
  byteSize: number | null;
};

export type AuditSubspaceIntegrationProvider = {
  id: string;
  status: string;
  integration: { id: string; name: string };
  provider: { id: string; name: string };
  currentVersion?: { id: string } | null;
  areCallbacksEnabled: boolean;
};

export type AuditSubspaceIntegrationInstanceGroup = {
  id: string;
  status: string;
  name: string;
  description: string | null;
  isMagicMcpBacking?: boolean;
  identity?: { id: string } | null;
  identityActor?: { id: string } | null;
  archivedAt: Date | null;
};

export type AuditSubspaceIntegrationInstanceProvider = {
  id: string;
  status: string;
  integration?: { id: string; name: string } | null;
  integrationInstance?: { id: string; name: string } | null;
  integrationInstanceGroup?: { id: string; name: string } | null;
  integrationProvider?: { id: string; provider: { id: string; name: string } } | null;
};

export type AuditSubspaceIntegrationSetupSession = SubspaceIntegrationSetupSession & {
  integration?: { id: string; name: string } | null;
};

export type AuditSubspaceAgent = {
  id: string;
  status: string;
  type: string;
  name: string;
  description: string | null;
  slug: string;
};

export type AuditSubspaceAgentClient = {
  id: string;
  type: string;
  name: string;
};

export type AuditSubspaceIdentityActor = {
  id: string;
  type: string;
  status: string;
  name: string;
  description: string | null;
};

export type AuditSubspaceIdentity = {
  id: string;
  status: string;
  name: string | null;
  description: string | null;
  actor?: { id: string; name: string } | null;
};

export type AuditSubspaceIdentityCredential = {
  id: string;
  status: string;
  identity: { id: string; name: string | null };
  deployment?: { id: string } | null;
  config?: { id: string } | null;
  authConfig?: { id: string } | null;
};

export type AuditSubspaceIdentityDelegation = {
  id: string;
  status: string;
  delegationLevel: number;
  permissions: string[];
  deniedReason: string | null;
  note: string | null;
  wasCoveredByPreviousDelegationAndAutoApproved: boolean;
  identity: { id: string; name: string | null };
};

export type AuditSubspaceIdentityDelegationConfig = {
  id: string;
  status: string;
  isDefault: boolean;
  name: string | null;
  description: string | null;
};

export type AuditSubspaceProtoGuardFilterDefinition = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  issueType: string;
  severity: string;
  scoreWeight: number;
  defaultEnabled: boolean;
  defaultAlertConfidenceThreshold: number;
};

export type AuditSubspaceProtoGuardFilterSetting = {
  filter: AuditSubspaceProtoGuardFilterDefinition;
  settingId: string | null;
  enabled: boolean;
  isUsingDefaultEnabled: boolean;
  alertConfidenceThreshold: number;
  isUsingDefaultConfidenceThreshold: boolean;
};

export type AuditSubspaceProtoGuardAlertThreshold = {
  settingId: string | null;
  alertFilterCountThreshold: number;
  isUsingDefault: boolean;
  defaultAlertFilterCountThreshold: number;
};

export type AuditSubspaceProtoGuardTenantSetting = {
  settingId: string | null;
  enabled: boolean;
  alertProbabilityThreshold: number;
  isUsingDefaultProbabilityThreshold: boolean;
  defaultAlertProbabilityThreshold: number;
  alertFilterCountThreshold: number;
  isUsingDefaultFilterCountThreshold: boolean;
  defaultAlertFilterCountThreshold: number;
};

export type AuditSubspaceProtoGuardSuppression = {
  id: string;
  status: string;
  reason: string | null;
  filter: { id: string; key: string; name: string };
  providerId: string | null;
  toolKey: string | null;
  hasContentHmac: boolean;
  expiresAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
};

export type AuditSubspaceProtoGuardAlertMatch = {
  filter: { key: string; name: string };
  issueType: string;
  severity: string;
  confidence: number;
  confidenceThreshold: number;
  scoreWeight: number;
  path: string;
  startOffset: number;
  endOffset: number;
  description: string | null;
};

export type AuditSubspaceProtoGuardAlert = {
  id: string;
  runId: string;
  messageId: string;
  sessionId: string;
  connectionId: string | null;
  providerRunId: string | null;
  issueTypes: string[];
  score: number;
  maxScore: number;
  confidence: number;
  triggeredFilterCount: number;
  matchedInstanceCount: number;
  alertFilterCountThreshold: number;
  alertByConfidence: boolean;
  alertByFilterCount: boolean;
  matches: AuditSubspaceProtoGuardAlertMatch[];
  createdAt: Date;
};

export type AuditConsumerProviderDeployment = {
  providerTemplate: { id: string; name: string };
  provider: { id: string; name: string };
  magicMcpServer: { id: string; name: string | null };
  integrationInstanceId: string | null;
};

export type AuditConsumerSurfaceProviderGroup = {
  id: string;
  name: string;
  description: string | null;
  index: number;
};

export type FabricEnterprise = {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
};

export type FabricEnterpriseMemberRole = 'super_admin';

export type FabricEnterpriseMember = {
  id: string;
  status: 'active' | 'inactive';
  roles: FabricEnterpriseMemberRole[];
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type FabricEnterpriseInvite = {
  id: string;
  email: string;
  status: 'pending' | 'accepted' | 'rejected' | 'deleted';
  roles: FabricEnterpriseMemberRole[];
  createdAt: Date;
  expiresAt: Date;
  deletedAt: Date | null;
  acceptedAt: Date | null;
  rejectedAt: Date | null;
};

export type FabricBillingPlan = {
  id: string;
};

export type FabricEnterpriseUser = {
  id: string;
};

export type FabricBillingAccount = {
  id: string;
  organizationId: string;
};

export type FabricOrganizationSubscription = {
  id: string;
  organizationId: string;
  planId: string;
};

export type FabricUserTenant = {
  oid: bigint;
  id: string;
  type: 'account_system_users' | 'account_managed_users' | 'account_sso_users';
  accountOid: bigint;
  canEditName: boolean;
  canEditEmail: boolean;
  canEditImage: boolean;
  canJoinOrganization: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type KeyProviderEventKeyProvider = {
  object: 'nebula#key_provider';
  id: string;
  name: string;
  type: 'aws_kms' | 'gcp_kms' | 'azure_key_vault' | 'local';
  owner: 'tenant' | 'system';
  status: 'active' | 'inactive' | 'degraded';
  isMetorialManaged: boolean;
  keyReuseTimeSeconds: number | null;
  keyInfo: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
};

export type KeyProviderEventValidation = {
  object: 'key_provider_validation';
  keyProviderId: string;
  description: Record<string, unknown>;
};

export type KeyProviderEventBase = {
  organization: Organization;
  project: Project;
  performedBy: OrganizationActor;
  context?: Context;
};

export type OrganizationUpdateInput = {
  name?: string;
  slug?: string;
  image?: PrismaJson.EntityImage;
  imageFileId?: string | null;
};

export type ProjectCreateInput = {
  name: string;
  magicMcpSessionDurationMinutes?: number;
};

export type ProjectUpdateInput = {
  hidePublicRemoteProviders?: boolean;
  name?: string;
  slug?: string;
  onlyAllowTrustedProviders?: boolean;
  magicMcpSessionDurationMinutes?: number;
};

export type InstanceCreateInput = {
  name: string;
  type: Instance['type'];
};

export type InstanceUpdateInput = {
  name?: string;
  slug?: string;
  type?: Instance['type'];
};

export type AuditProject = Project & {
  organization: Organization;
};

export type AuditInstance = Instance & {
  organization: Organization;
  project: Project;
  sandbox?: Sandbox | null;
};

export type AuditProjectBrand = ProjectBrand & {
  project: Project & { organization: Organization };
};

export type AuditAccessRole = AccessRole & {
  organization: Organization;
};

export type AuditAccessPolicy = AccessPolicy & {
  organization: Organization;
  accessPolicyRoles: (AccessPolicyRole & {
    accessRole: AccessRole;
  })[];
  accessPolicyProjects: (AccessPolicyProject & {
    project: Project;
  })[];
  accessPolicyInstances: (AccessPolicyInstance & {
    instance: Instance & {
      project: Project;
      organization: Organization;
    };
  })[];
};

export type AuditOrganizationActor = OrganizationActor & {
  organization: Organization;
  teams?: (TeamMember & { team: Team })[] | null;
  member?: OrganizationMember | null;
};

export type AuditOrganizationMember = OrganizationMember & {
  organization: Organization;
  actor: OrganizationActor & {
    teams: (TeamMember & { team: Team })[];
  };
  policies?: (AccessPolicyAssignment & {
    accessPolicy: AccessPolicy;
  })[];
  user: { id: string; email: string; name: string; image: PrismaJson.EntityImage };
};

export type AuditOrganizationInvite = OrganizationInvite & {
  organization: Organization;
  invitedBy: OrganizationActor;
};

export type AuditTeam = Team & {
  organization: Organization;
  projects: (TeamProject & { project: Project })[];
  policies?: (AccessPolicyAssignment & {
    accessPolicy: AccessPolicy;
  })[];
};

export type AuditServiceAccount = ServiceAccount & {
  organization: Organization;
  portal?: Portal | null;
  consumerProfile?: ConsumerProfile | null;
  policies?: (AccessPolicyAssignment & {
    accessPolicy: AccessPolicy;
  })[];
  oauthApplication: OAuthApplication & {
    organization: Organization | null;
    clientSecrets?: OAuthApplicationClientSecret[] | null;
  };
};

export type AuditOAuthApplication = OAuthApplication & {
  organization: Organization | null;
  clientSecrets?: OAuthApplicationClientSecret[] | null;
};

export type FileFabricOwner = {
  instance?: { oid: bigint };
  organization?: { oid: bigint };
  fileSize: number;
  auditScope?: AuditScope;
};

export type AuditFile = File & {
  purpose: { slug: string };
};

export type AuditDocument = Document & {
  file: { id: string };
  parentDocument: { id: string } | null;
  currentVersion?: { id: string } | null;
  content: { content: string };
};

export type AuditDocumentCommentEventDocument = { id: string; title: string };

export type AuditStore = Store;

export type AuditSkillGroup = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  allowConsumerSkillAssignment: boolean;
  skillIds: string[];
};

export type AuditSkillTemplate = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status: string;
};

export type AuditSkillMergeRequest = {
  id: string;
  title: string;
  status: string;
  direction: string;
  sourceSkillId: string;
  targetSkillId: string;
};

export type AuditSkillSecurityReview = {
  id: string;
  skillId: string;
  securityScore: number | null;
  risk: string | null;
};

export type AuditSkillShare = {
  consumerProfileId: string;
  permission: 'none' | 'read' | 'write' | 'owner';
  previousPermission: 'none' | 'read' | 'write' | 'owner';
};

export type AuditSandboxMachine = {
  id: string;
  name: string | null;
  imageId: string | null;
  regionIdentifier: string | null;
  specMemoryMiB: number | null;
  specVcpus: number | null;
};

export type AuditSandboxDisk = {
  id: string;
  name: string | null;
  type: string;
  sizeBytes: number | null;
  regionIdentifier: string | null;
};

export type AuditSandboxImage = {
  id: string;
  name: string | null;
};

export type AuditSandboxImageBuild = {
  id: string;
  imageId: string;
  status: string;
};

export type AuditAiGatewayConfig = {
  logRetentionDays: number;
  settings: Record<string, unknown>;
};

export type AuditAiGatewayToken = {
  id: string;
  name: string;
  consumerRef: string | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
};

export type AuditAiGatewayProviderConnection = {
  id: string;
  name: string;
  providerSlug: string;
  status: string;
  priority: number;
};

export type AuditAiGatewayVirtualModel = {
  id: string;
  slug: string;
  name: string;
  versionId: string | null;
  versionNumber: number | null;
};

export type AuditAiGatewayRuleset = {
  id: string;
  kind: 'global' | 'shared' | 'custom';
  name: string | null;
  description: string | null;
  priority: number;
  config: Record<string, unknown>;
};

export type AuditAiGatewayRulesetAssignment = {
  id: string;
  rulesetId: string;
  rulesetName: string | null;
  subjectKind: 'consumer_group' | 'consumer' | 'token';
  subjectId: string;
  subjectName: string | null;
};

export type AuditAiGatewayLimit = {
  id: string;
  name: string | null;
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  rulesetId: string | null;
  rulesetName: string | null;
  tokenId: string | null;
  consumerId: string | null;
  metric: string;
  amount: number;
  interval: string;
  mode: string;
  pool: string;
  enforced: boolean;
};

export type AuditAiGatewayModelAccessRule = {
  id: string;
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  rulesetId: string | null;
  rulesetName: string | null;
  tokenId: string | null;
  consumerId: string | null;
  targetKind: string;
  targetSlug: string;
  effect: string;
  enforced: boolean;
  note: string | null;
};

export type AuditAiGatewayModelAccessPolicy = {
  id: string | null;
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  rulesetId: string | null;
  rulesetName: string | null;
  tokenId: string | null;
  consumerId: string | null;
  modelDefault: string | null;
  providerDefault: string | null;
};

export type AuditAiGatewayLimitAlert = {
  id: string;
  name: string | null;
  limitId: string;
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  thresholds: number[];
  enabled: boolean;
};

export type AuditAiGatewayAlertRecipient = {
  id: string;
  limitAlertId: string | null;
  memberId: string;
};

export type AuditAiGatewayExport = {
  id: string;
  kind: 'logs' | 'usage';
  format: 'csv' | 'jsonl';
  from: Date;
  to: Date;
  query: Record<string, unknown>;
  includeContent: boolean;
  expiresAt: Date;
};

export type AuditAiGatewayLogDrain = {
  id: string;
  name: string;
  provider: string;
  config: Record<string, unknown>;
  secretHint: string | null;
  filter: Record<string, unknown>;
  includeContent: boolean;
  status: string;
};

export type AuditAiGatewayInferenceLog = {
  id: string;
  requestedModel: string;
  status: string;
};

export type AuditTelemetryExportDestination = {
  id: string;
  provider: string;
  name: string;
  description: string | null;
  status: string;
  config: Record<string, unknown>;
};

export type AuditTelemetryExportSource = {
  kind: string;
  status: string;
  filter: Record<string, unknown>;
  destinationIds: string[];
};

export type SandboxMachineLifecycleAction = 'start' | 'pause' | 'hibernate' | 'restart';
export type SandboxMachineAccessKind = 'shell' | 'files' | 'port';
export type SandboxMachineExecOutcome = 'exited' | 'deadline' | 'disconnected' | 'rejected';

export type StoreItemFabricOperation = {
  type: 'add' | 'modify' | 'remove';
  kind: StoreItem['kind'];
  path: string;
  previousPath?: string;
  itemId?: string;
  fileId?: string;
  documentId?: string;
};

export type SkillStoreFabricOwner = {
  instance: { oid: bigint };
  storeSize: number;
};

export type AuditConsumerSurface = ConsumerSurface & {
  portal?: { id: string } | null;
};

export type AuditConsumerProfile = ConsumerProfile & {
  consumer: { id: string; email: string };
  surface: AuditConsumerSurface;
};

export type AuditInstanceConsumer = InstanceConsumer & {
  consumer: Consumer & {
    user: { id: string } | null;
    organizationMember: { id: string } | null;
  };
};

export type AuditConsumerSession = ConsumerSession & {
  consumerProfile: AuditConsumerProfile;
};

export type AuditConsumerDevice = ConsumerDevice & {
  consumerProfile: ConsumerProfile;
  clients: (ConsumerDeviceClient & {
    mcpClientType: McpClientType;
    excludedMagicMcpServers: { magicMcpServer: Pick<MagicMcpServer, 'id'> }[];
    excludedSkills: { skill: Pick<Skill, 'id'> }[];
  })[];
};

export type AuditAgentTrackingIngestToken = AgentTrackingIngestToken & {
  consumer: Pick<Consumer, 'id'>;
  consumerDevice: Pick<ConsumerDevice, 'id'> | null;
};

export type AuditAgentTrackingIngestSource = AgentTrackingIngestSource & {
  instance: Pick<Instance, 'id'>;
};

export type AuditAgentTrackingView = AgentTrackingView & {
  instance: Pick<Instance, 'id'>;
  creatorActor: Pick<OrganizationActor, 'id'> | null;
};

export type AgentTrackingViewInput = {
  name?: string;
  kind?: string;
  params?: PrismaJson.AgentTrackingViewParams;
};

export type AgentTrackingOrganizationSettingsValues = {
  organizationId: string;
  privacy: { hideIndividuals: boolean; minGroupUsers: number };
  desktop: {
    toolDetails: boolean;
    sessionContext: boolean;
    sessionTitles: boolean;
    historyImport: boolean;
    historyImportDays: number;
  };
  links: { ticketUrlTemplate: string | null };
};

export type AgentTrackingProjectSettingsValues = {
  organizationId: string;
  projectId: string;
  retention: {
    recordDays: number | null;
    contentDays: number | null;
    usageDays: number | null;
  };
};

export type AgentTrackingInstanceSettingsValues = {
  organizationId: string;
  projectId: string;
  instanceId: string;
  content: { mode: AgentTrackingContentMode };
  classification: { deterministicEnabled: boolean; aiEnabled: boolean };
};

export type AgentTrackingSettingsValues =
  | AgentTrackingOrganizationSettingsValues
  | AgentTrackingProjectSettingsValues
  | AgentTrackingInstanceSettingsValues;

export type AgentTrackingSettingsInput = {
  privacy?: Partial<AgentTrackingOrganizationSettingsValues['privacy']>;
  desktop?: Partial<AgentTrackingOrganizationSettingsValues['desktop']>;
  links?: Partial<AgentTrackingOrganizationSettingsValues['links']>;
  retention?: Partial<AgentTrackingProjectSettingsValues['retention']>;
  content?: Partial<AgentTrackingInstanceSettingsValues['content']>;
  classification?: Partial<AgentTrackingInstanceSettingsValues['classification']>;
};

export type AuditPortal = Portal & {
  surface: { id: string };
};

export type AuditConsumerAccessTarget = {
  providerTemplate: ProviderTemplate | null;
  magicMcpServer: MagicMcpServer | null;
  skill: Skill | null;
  skillTemplate: SkillTemplate | null;
  skillGroup: SkillGroup | null;
  skillMarketplace: SkillMarketplace | null;
  skillPlugin: SkillPlugin | null;
};

export type AuditConsumerAccess = ConsumerAccess &
  AuditConsumerAccessTarget & {
    surface: { id: string };
    consumerGroup: ConsumerGroup;
    listing: ConsumerAccessListing | null;
  };

export type AuditConsumerAccessListing = ConsumerAccessListing &
  Omit<AuditConsumerAccessTarget, 'skillPlugin'> & {
    surface: { id: string };
    skillPlugin?: SkillPlugin | null;
  };

export type AuditConsumerAccessRequest = ConsumerAccessRequest & {
  surface: { id: string };
  consumerProfile: { id: string; email: string };
  providerTemplate: ProviderTemplate | null;
  magicMcpServer: MagicMcpServer | null;
};

export type AuditMagicMcpEndpoint = MagicMcpEndpoint & {
  consumerProfile: { id: string } | null;
  skillPlugin: { id: string } | null;
  members: { type: string; magicMcpServer: { id: string; name: string | null } | null }[];
  servers: { magicMcpServer: { id: string; name: string | null } }[];
  skillSelections: { skill: { id: string } | null; skillGroup: { id: string } | null }[];
};

export type AuditMagicMcpGroup = MagicMcpGroup & {
  servers: { magicMcpServer: { id: string; name: string | null } }[];
};

export type AuditMagicMcpToken = MagicMcpToken & {
  magicMcpServer: { id: string } | null;
  magicMcpEndpoint: { id: string } | null;
  skillPlugin: { id: string } | null;
  groups: { magicMcpGroup: { id: string } }[];
};

export type MagicMcpServerMembershipFabricChange = {
  operation: 'add' | 'remove';
  servers: { id: string; name: string | null }[];
};

// prettier-ignore
export interface FabricEvents {
  'sandbox.tenant.created:after': { tenant: SandboxTenant };

  'organization.telemetry_export.destination.created:after': { organization: Organization; auditScope: AuditScope; destination: AuditTelemetryExportDestination };
  'organization.telemetry_export.destination.updated:after': { organization: Organization; auditScope: AuditScope; destination: AuditTelemetryExportDestination; previousDestination: AuditTelemetryExportDestination };
  'organization.telemetry_export.destination.deleted:after': { organization: Organization; auditScope: AuditScope; destination: AuditTelemetryExportDestination };
  'organization.telemetry_export.destination.resumed:after': { organization: Organization; auditScope: AuditScope; destination: AuditTelemetryExportDestination };
  'organization.telemetry_export.source.updated:after': { organization: Organization; auditScope: AuditScope; source: AuditTelemetryExportSource; previousSource: AuditTelemetryExportSource };
  'organization.telemetry_export.migrated:after': { organization: Organization; auditLogStreamIds: string[]; destinationIds: string[] };
  'ai_gateway.project.created:after': { organization: Organization; project: Project; gatewayProjectId: string };
  'ai_gateway.config.updated:after': { auditScope: AuditScope; instance: Instance; config: AuditAiGatewayConfig; previousConfig: AuditAiGatewayConfig };
  'ai_gateway.cache.purged:after': { auditScope: AuditScope; instance: Instance; tokenId: string | null; purged: number };
  'ai_gateway.token.created:after': { auditScope: AuditScope; instance: Instance; token: AuditAiGatewayToken };
  'ai_gateway.token.updated:after': { auditScope: AuditScope; instance: Instance; token: AuditAiGatewayToken; previousToken: AuditAiGatewayToken };
  'ai_gateway.token.revoked:after': { auditScope: AuditScope; instance: Instance; token: AuditAiGatewayToken };
  'ai_gateway.ruleset.created:after': { auditScope: AuditScope; instance: Instance; ruleset: AuditAiGatewayRuleset };
  'ai_gateway.ruleset.updated:after': { auditScope: AuditScope; instance: Instance; ruleset: AuditAiGatewayRuleset; previousRuleset: AuditAiGatewayRuleset };
  'ai_gateway.ruleset.archived:after': { auditScope: AuditScope; instance: Instance; ruleset: AuditAiGatewayRuleset };
  'ai_gateway.ruleset_assignment.created:after': { auditScope: AuditScope; instance: Instance; assignment: AuditAiGatewayRulesetAssignment };
  'ai_gateway.ruleset_assignment.deleted:after': { auditScope: AuditScope; instance: Instance; assignment: AuditAiGatewayRulesetAssignment };
  'ai_gateway.limit.created:after': { auditScope: AuditScope; instance: Instance; limit: AuditAiGatewayLimit };
  'ai_gateway.limit.updated:after': { auditScope: AuditScope; instance: Instance; limit: AuditAiGatewayLimit; previousLimit: AuditAiGatewayLimit };
  'ai_gateway.limit.deleted:after': { auditScope: AuditScope; instance: Instance; limit: AuditAiGatewayLimit };
  'ai_gateway.model_access_rule.created:after': { auditScope: AuditScope; instance: Instance; rule: AuditAiGatewayModelAccessRule };
  'ai_gateway.model_access_rule.updated:after': { auditScope: AuditScope; instance: Instance; rule: AuditAiGatewayModelAccessRule; previousRule: AuditAiGatewayModelAccessRule };
  'ai_gateway.model_access_rule.deleted:after': { auditScope: AuditScope; instance: Instance; rule: AuditAiGatewayModelAccessRule };
  'ai_gateway.model_access_policy.updated:after': { auditScope: AuditScope; instance: Instance; policy: AuditAiGatewayModelAccessPolicy; previousPolicy: AuditAiGatewayModelAccessPolicy };
  'ai_gateway.limit_alert.created:after': { auditScope: AuditScope; instance: Instance; limitAlert: AuditAiGatewayLimitAlert };
  'ai_gateway.limit_alert.updated:after': { auditScope: AuditScope; instance: Instance; limitAlert: AuditAiGatewayLimitAlert; previousLimitAlert: AuditAiGatewayLimitAlert };
  'ai_gateway.limit_alert.deleted:after': { auditScope: AuditScope; instance: Instance; limitAlert: AuditAiGatewayLimitAlert };
  'ai_gateway.alert_recipient.created:after': { auditScope: AuditScope; instance: Instance; alertRecipient: AuditAiGatewayAlertRecipient };
  'ai_gateway.alert_recipient.deleted:after': { auditScope: AuditScope; instance: Instance; alertRecipient: AuditAiGatewayAlertRecipient };
  'ai_gateway.provider_connection.created:after': { auditScope: AuditScope; instance: Instance; connection: AuditAiGatewayProviderConnection };
  'ai_gateway.provider_connection.updated:after': { auditScope: AuditScope; instance: Instance; connection: AuditAiGatewayProviderConnection; previousConnection: AuditAiGatewayProviderConnection };
  'ai_gateway.provider_connection.archived:after': { auditScope: AuditScope; instance: Instance; connection: AuditAiGatewayProviderConnection };
  'ai_gateway.virtual_model.created:after': { auditScope: AuditScope; instance: Instance; virtualModel: AuditAiGatewayVirtualModel };
  'ai_gateway.virtual_model.updated:after': { auditScope: AuditScope; instance: Instance; virtualModel: AuditAiGatewayVirtualModel; previousVirtualModel: AuditAiGatewayVirtualModel };
  'ai_gateway.virtual_model.archived:after': { auditScope: AuditScope; instance: Instance; virtualModel: AuditAiGatewayVirtualModel };
  'ai_gateway.export.created:after': {
    auditScope: AuditScope;
    instance: Instance;
    export: AuditAiGatewayExport;
  };
  'ai_gateway.log_drain.created:after': { auditScope: AuditScope; instance: Instance; logDrain: AuditAiGatewayLogDrain };
  'ai_gateway.log_drain.updated:after': { auditScope: AuditScope; instance: Instance; logDrain: AuditAiGatewayLogDrain; previousLogDrain: AuditAiGatewayLogDrain };
  'ai_gateway.log_drain.secret_rotated:after': { auditScope: AuditScope; instance: Instance; logDrain: AuditAiGatewayLogDrain };
  'ai_gateway.log_drain.deleted:after': { auditScope: AuditScope; instance: Instance; logDrain: AuditAiGatewayLogDrain };
  'ai_gateway.inference_log.deleted:after': { auditScope: AuditScope; instance: Instance; inferenceLog: AuditAiGatewayInferenceLog };

  'sandbox.machine.created:after': { auditScope: AuditScope; machine: AuditSandboxMachine };
  'sandbox.machine.updated:after': { auditScope: AuditScope; machine: AuditSandboxMachine; previousMachine: AuditSandboxMachine };
  'sandbox.machine.deleted:after': { auditScope: AuditScope; machine: AuditSandboxMachine };
  'sandbox.machine.lifecycle:after': { auditScope: AuditScope; machine: AuditSandboxMachine; action: SandboxMachineLifecycleAction };
  'sandbox.machine.access.created:after': { auditScope: AuditScope; machine: AuditSandboxMachine; kind: SandboxMachineAccessKind; ports: number[] | '*' | null; ttlSeconds: number | null };
  'sandbox.machine.exec:after': { auditScope: AuditScope; machine: AuditSandboxMachine; commandByteSize: number; outcome: SandboxMachineExecOutcome; exitCode: number | null; timedOut: boolean; durationMs: number };

  'sandbox.disk.created:after': { auditScope: AuditScope; disk: AuditSandboxDisk; sourceDiskId: string | null; sourceImageId: string | null };
  'sandbox.disk.updated:after': { auditScope: AuditScope; disk: AuditSandboxDisk; previousDisk: AuditSandboxDisk };
  'sandbox.disk.deleted:after': { auditScope: AuditScope; disk: AuditSandboxDisk };
  'sandbox.disk.resized:after': { auditScope: AuditScope; disk: AuditSandboxDisk; resizeId: string; sizeBytes: number | null; retry: boolean };

  'sandbox.image.created:after': { auditScope: AuditScope; image: AuditSandboxImage };
  'sandbox.image.updated:after': { auditScope: AuditScope; image: AuditSandboxImage; previousImage: AuditSandboxImage };
  'sandbox.image.deleted:after': { auditScope: AuditScope; image: AuditSandboxImage };
  'sandbox.image.build.created:after': { auditScope: AuditScope; build: AuditSandboxImageBuild };
  'sandbox.image.build.cancelled:after': { auditScope: AuditScope; build: AuditSandboxImageBuild };

  'user.created:before': { context?: Context };
  'user.created:after': { user: User, performedBy: User; context?: Context };
  'user.updated:before': { user: User, performedBy: User; context?: Context };
  'user.updated:after': { user: User, performedBy: User; context?: Context };
  'user.deleted:before': { user: User, performedBy: User; context?: Context };
  'user.deleted:after': { user: User, performedBy: User; context?: Context };

  'user_tenant.created:after': { userTenant: FabricUserTenant };

  'enterprise.user.created:after': { user: FabricEnterpriseUser };
  'enterprise.user.updated:after': { user: FabricEnterpriseUser };
  'enterprise.user.deleted:after': { user: FabricEnterpriseUser };
  'enterprise.updated:after': { enterprise: FabricEnterprise };

  'user.session.created:before': { user: User, performedBy: User; context?: Context };
  'user.session.created:after': { user: User, session: UserSession, performedBy: User; context?: Context };
  'user.session.deleted:before': { user: User, session: UserSession, performedBy: User; context?: Context };
  'user.session.deleted:after': { user: User, session: UserSession, performedBy: User; context?: Context };

  'organization.created:before': { performedBy: User; context: Context };
  'organization.created:after': { organization: Organization, performedBy: User; context: Context };
  'organization.initialized:after': { organization: Organization; auditScope: AuditScope };
  'organization.updated:before': { organization: Organization; input: OrganizationUpdateInput; auditScope: AuditScope };
  'organization.updated:after': { organization: Organization; previousOrganization: Organization; input: OrganizationUpdateInput; auditScope: AuditScope };
  'organization.deleted:before': { organization: Organization; source: ResourceDeletionSource; verification?: SecretVerification; auditScope: AuditScope };
  'organization.deleted:after': { organization: Organization; auditScope: AuditScope };
  'organization.restored:before': { organization: Organization; auditScope: AuditScope };
  'organization.restored:after': { organization: Organization; previousOrganization: Organization; auditScope: AuditScope };
  'organization.banned:before': { organization: Organization; reason: string; auditScope: AuditScope };
  'organization.banned:after': { organization: Organization; reason: string; auditScope: AuditScope };
  'organization.unbanned:after': { organization: Organization; previousOrganization: Organization; auditScope: AuditScope };
  'organization.purged:after': { organization: Organization; auditScope: AuditScope };

  'organization.audit_log_stream.created:before': { organization: Organization; auditScope: AuditScope; input: { provider: AuditLogStream['provider'] } };
  'organization.audit_log_stream.created:after': { organization: Organization; auditScope: AuditScope; auditLogStream: AuditLogStream; input: { provider: AuditLogStream['provider'] } };
  'organization.audit_log_stream.updated:before': { organization: Organization; auditScope: AuditScope; auditLogStream: AuditLogStream; input: { provider?: AuditLogStream['provider']; status?: AuditLogStream['status'] } };
  'organization.audit_log_stream.updated:after': { organization: Organization; auditScope: AuditScope; auditLogStream: AuditLogStream; previousAuditLogStream: AuditLogStream; input: { provider?: AuditLogStream['provider']; status?: AuditLogStream['status'] } };
  'organization.audit_log_stream.deleted:before': { organization: Organization; auditScope: AuditScope; auditLogStream: AuditLogStream };
  'organization.audit_log_stream.deleted:after': { organization: Organization; auditScope: AuditScope; auditLogStream: AuditLogStream };
  'organization.audit_log_stream.paused:before': { organization: Organization; auditScope: AuditScope; auditLogStream: AuditLogStream };
  'organization.audit_log_stream.paused:after': { organization: Organization; auditScope: AuditScope; auditLogStream: AuditLogStream; previousAuditLogStream: AuditLogStream };
  'organization.audit_log_stream.resumed:before': { organization: Organization; auditScope: AuditScope; auditLogStream: AuditLogStream };
  'organization.audit_log_stream.resumed:after': { organization: Organization; auditScope: AuditScope; auditLogStream: AuditLogStream; previousAuditLogStream: AuditLogStream };

  'organization.event_destination.created:before': { organization: Organization; auditScope: AuditScope; input: { type: EventDestination['type'] } };
  'organization.event_destination.created:after': { organization: Organization; auditScope: AuditScope; eventDestination: EventDestination & { webhookDestination: WebhookDestination | null }; input: { type: EventDestination['type'] } };
  'organization.event_destination.updated:before': { organization: Organization; auditScope: AuditScope; eventDestination: EventDestination & { webhookDestination: WebhookDestination | null }; input: { name?: string; description?: string | null } };
  'organization.event_destination.updated:after': { organization: Organization; auditScope: AuditScope; eventDestination: EventDestination & { webhookDestination: WebhookDestination | null }; previousEventDestination: EventDestination & { webhookDestination: WebhookDestination | null }; input: { name?: string; description?: string | null } };
  'organization.event_destination.archived:before': { organization: Organization; auditScope: AuditScope; eventDestination: EventDestination };
  'organization.event_destination.archived:after': { organization: Organization; auditScope: AuditScope; eventDestination: EventDestination & { webhookDestination: WebhookDestination | null }; previousEventDestination: EventDestination };
  'organization.event_destination.webhook_secret_rotated:before': { organization: Organization; auditScope: AuditScope; eventDestination: EventDestination & { webhookDestination: WebhookDestination | null } };
  'organization.event_destination.webhook_secret_rotated:after': { organization: Organization; auditScope: AuditScope; eventDestination: EventDestination & { webhookDestination: WebhookDestination | null }; previousEventDestination: EventDestination & { webhookDestination: WebhookDestination | null } };
  'organization.event_destination.pinged:before': { organization: Organization; auditScope: AuditScope; eventDestination: EventDestination };
  'organization.event_destination.pinged:after': { organization: Organization; auditScope: AuditScope; eventDestination: EventDestination; eventDelivery: EventDeliveryIntent & { systemEvent: SystemEvent; eventDestination: EventDestination } };

  'organization.event_delivery.retried:before': { organization: Organization; auditScope: AuditScope; eventDelivery: EventDeliveryIntent & { systemEvent: SystemEvent; eventDestination: EventDestination } };
  'organization.event_delivery.retried:after': { organization: Organization; auditScope: AuditScope; eventDelivery: EventDeliveryIntent & { systemEvent: SystemEvent; eventDestination: EventDestination }; previousEventDelivery: EventDeliveryIntent };

  'instance.event_destination_listener.created:before': { instance: Instance; auditScope: AuditScope; input: { type: EventDestinationListener['type'] } };
  'instance.event_destination_listener.created:after': { instance: Instance; auditScope: AuditScope; listener: EventDestinationListener & { eventDestination: EventDestination }; input: { type: EventDestinationListener['type'] } };
  'instance.event_destination_listener.updated:before': { instance: Instance; auditScope: AuditScope; listener: EventDestinationListener & { eventDestination: EventDestination }; input: { eventTypes?: string[]; triggers?: string[] } };
  'instance.event_destination_listener.updated:after': { instance: Instance; auditScope: AuditScope; listener: EventDestinationListener & { eventDestination: EventDestination }; previousListener: EventDestinationListener & { eventDestination: EventDestination }; input: { eventTypes?: string[]; triggers?: string[] } };
  'instance.event_destination_listener.deleted:before': { instance: Instance; auditScope: AuditScope; listener: EventDestinationListener & { eventDestination: EventDestination } };
  'instance.event_destination_listener.deleted:after': { instance: Instance; auditScope: AuditScope; listener: EventDestinationListener & { eventDestination: EventDestination } };

  'organization.actor.created:before': { organization: Organization; input: { type: OrganizationActor['type'] | 'primary_system'; name: string; email?: string; image?: PrismaJson.EntityImage }; auditScope: AuditScope };
  'organization.actor.created:after': { organization: Organization; actor: AuditOrganizationActor; auditScope: AuditScope };
  'organization.actor.updated:before': { organization: Organization; actor: OrganizationActor; input: { type?: OrganizationActor['type']; name?: string; email?: string; image?: PrismaJson.EntityImage }; auditScope: AuditScope };
  'organization.actor.updated:after': { organization: Organization; actor: AuditOrganizationActor; previousActor: OrganizationActor; input: { type?: OrganizationActor['type']; name?: string; email?: string; image?: PrismaJson.EntityImage }; auditScope: AuditScope };

  'organization.member.created:before': { organization: Organization; actor: OrganizationActor; user: User; auditScope: AuditScope };
  'organization.member.created:after': { organization: Organization; actor: OrganizationActor; user: User; member: AuditOrganizationMember; auditScope: AuditScope };
  'organization.member.updated:before': { organization: Organization; member: OrganizationMember; input: { role?: OrganizationMember['role'] }; auditScope: AuditScope };
  'organization.member.updated:after': { organization: Organization; member: AuditOrganizationMember; previousMember: OrganizationMember; input: { role?: OrganizationMember['role'] }; auditScope: AuditScope };
  'organization.member.deleted:before': { organization: Organization; member: OrganizationMember; auditScope: AuditScope };
  'organization.member.deleted:after': { organization: Organization; member: AuditOrganizationMember; auditScope: AuditScope };

  'organization.config.updated:before': { organization: Organization; user: User; config: OrganizationConfig; auditScope: AuditScope; input: { value: unknown } };
  'organization.config.updated:after': { organization: Organization; user: User; config: OrganizationConfig; previousConfig: OrganizationConfig; auditScope: AuditScope; input: { value: unknown } };
  'organization.layout.updated:before': { organization: Organization; user: User; layout: OrganizationLayout; auditScope: AuditScope; input: { value: unknown } };
  'organization.layout.updated:after': { organization: Organization; user: User; layout: OrganizationLayout; previousLayout: OrganizationLayout; auditScope: AuditScope; input: { value: unknown } };

  'organization.audit_log_retention.updated:before': { organization: Organization; auditScope: AuditScope; input: { auditLogRetentionInDays: number } };
  'organization.audit_log_retention.updated:after': { organization: Organization; previousOrganization: Organization; auditScope: AuditScope; input: { auditLogRetentionInDays: number } };

  'organization.invitation.created:before': { organization: Organization; input: { role: OrganizationMember['role'] } & ({ type: 'email'; email: string; message?: string } | { type: 'link' } | { type: 'onboarding'; email: string; message?: string }); auditScope: AuditScope };
  'organization.invitation.created:after': { organization: Organization; invite: AuditOrganizationInvite; input: { role: OrganizationMember['role'] } & ({ type: 'email'; email: string; message?: string } | { type: 'link' } | { type: 'onboarding'; email: string; message?: string }); auditScope: AuditScope };
  'organization.invitation.updated:before': { organization: Organization; invite: OrganizationInvite; input: { role: OrganizationMember['role'] }; auditScope: AuditScope };
  'organization.invitation.updated:after': { organization: Organization; invite: AuditOrganizationInvite; previousInvite: OrganizationInvite; input: { role: OrganizationMember['role'] }; auditScope: AuditScope };
  'organization.invitation.deleted:before': { organization: Organization; invite: OrganizationInvite; auditScope: AuditScope };
  'organization.invitation.deleted:after': { organization: Organization; invite: AuditOrganizationInvite; auditScope: AuditScope };

  'organization.invitation.accepted:before': { organization: Organization; invite: OrganizationInvite; user: User; auditScope: AuditScope };
  'organization.invitation.accepted:after': { organization: Organization; invite: AuditOrganizationInvite; previousInvite: OrganizationInvite; user: User; auditScope: AuditScope };
  'organization.invitation.rejected:before': { organization: Organization; invite: OrganizationInvite; user: User; auditScope: AuditScope };
  'organization.invitation.rejected:after': { organization: Organization; invite: AuditOrganizationInvite; previousInvite: OrganizationInvite; user: User; auditScope: AuditScope };

  'organization.invitation.join.created:before': { organization: Organization; member: OrganizationMember; invite: OrganizationInvite; auditScope: AuditScope };
  'organization.invitation.join.created:after': { organization: Organization; member: OrganizationMember; invite: OrganizationInvite; join: OrganizationInviteJoin; auditScope: AuditScope };

  'organization.project.created:before': { organization: Organization; input: ProjectCreateInput; auditScope: AuditScope };
  'organization.project.created:after': { organization: Organization; project: AuditProject; input: ProjectCreateInput; auditScope: AuditScope };
  'organization.project.updated:before': { organization: Organization; project: Project; input: ProjectUpdateInput; auditScope: AuditScope };
  'organization.project.updated:after': { organization: Organization; project: AuditProject; previousProject: Project; input: ProjectUpdateInput; auditScope: AuditScope };
  'organization.project.retention.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { logRetentionInDays?: number; enforceSessionExpiry?: boolean } };
  'organization.project.retention.updated:after': { organization: Organization; project: Project; previousProject: Project; auditScope: AuditScope; input: { logRetentionInDays?: number; enforceSessionExpiry?: boolean } };
  'organization.project.auth_config_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { allowAuthConfigExport?: boolean; allowAuthConfigImport?: boolean; onlyAllowOAuthAuthMethods?: boolean; consumerAuthClientRegistrationsPerHourLimit?: number; consumerAuthClientRegistrationsPerMinuteLimit?: number } };
  'organization.project.auth_config_configuration.updated:after': { organization: Organization; project: Project; previousProject: Project; auditScope: AuditScope; input: { allowAuthConfigExport?: boolean; allowAuthConfigImport?: boolean; onlyAllowOAuthAuthMethods?: boolean; consumerAuthClientRegistrationsPerHourLimit?: number; consumerAuthClientRegistrationsPerMinuteLimit?: number }; configuration: { allowAuthConfigExport: boolean; allowAuthConfigImport: boolean; onlyAllowOAuthAuthMethods: boolean }; previousConfiguration: { allowAuthConfigExport: boolean; allowAuthConfigImport: boolean; onlyAllowOAuthAuthMethods: boolean } };
  'organization.project.workforce_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { autoAddOrganizationMembersToPortals?: boolean; allowConsumerSkillEditing?: boolean; allowConsumerSkillSelection?: boolean; allowOrganizationMemberFullSkillAccess?: boolean } };
  'organization.project.workforce_configuration.updated:after': { organization: Organization; project: Project; previousProject: Project; auditScope: AuditScope; input: { autoAddOrganizationMembersToPortals?: boolean; allowConsumerSkillEditing?: boolean; allowConsumerSkillSelection?: boolean; allowOrganizationMemberFullSkillAccess?: boolean } };
  'organization.project.integration_naming_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { useIntegrationNames?: boolean } };
  'organization.project.integration_naming_configuration.updated:after': { organization: Organization; project: Project; auditScope: AuditScope; input: { useIntegrationNames?: boolean }; configuration: { useIntegrationNames: boolean }; previousConfiguration: { useIntegrationNames: boolean } };
  'organization.project.tool_calling_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { collectOperationDescriptionForToolCalls?: boolean, messageProcessingTimeoutMs?: number } };
  'organization.project.tool_calling_configuration.updated:after': { organization: Organization; project: Project; auditScope: AuditScope; input: { collectOperationDescriptionForToolCalls?: boolean, messageProcessingTimeoutMs?: number }; configuration: { collectOperationDescriptionForToolCalls: boolean, messageProcessingTimeoutMs: number }; previousConfiguration: { collectOperationDescriptionForToolCalls: boolean, messageProcessingTimeoutMs: number } };
  'organization.project.sessionless_mcp_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { sessionlessMcpEnabled: boolean } };
  'organization.project.sessionless_mcp_configuration.updated:after': { organization: Organization; project: Project; auditScope: AuditScope; input: { sessionlessMcpEnabled: boolean }; configuration: { sessionlessMcpEnabled: boolean }; previousConfiguration: { sessionlessMcpEnabled: boolean } };
  'organization.project.data_retention_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { dataRetentionLevel?: ProjectDataRetentionLevel, storeToolCallAttachments?: boolean, collectErrors?: boolean, disableCallbacks?: boolean } };
  'organization.project.data_retention_configuration.updated:after': { organization: Organization; project: Project; auditScope: AuditScope; input: { dataRetentionLevel?: ProjectDataRetentionLevel, storeToolCallAttachments?: boolean, collectErrors?: boolean, disableCallbacks?: boolean }; configuration: { dataRetentionLevel: ProjectDataRetentionLevel, storeToolCallAttachments: boolean, collectErrors: boolean, disableCallbacks: boolean }; previousConfiguration: { dataRetentionLevel: ProjectDataRetentionLevel, storeToolCallAttachments: boolean, collectErrors: boolean, disableCallbacks: boolean } };
  'organization.project.reduced_subprocessors_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { reducedSubprocessors?: boolean } };
  'organization.project.reduced_subprocessors_configuration.updated:after': { organization: Organization; project: Project; auditScope: AuditScope; input: { reducedSubprocessors?: boolean }; configuration: { reducedSubprocessors: boolean }; previousConfiguration: { reducedSubprocessors: boolean } };
  'organization.project.ai_analysis_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { assistantEnabled?: boolean; aiAnalysisEnabled?: boolean; usageReviewsEnabled?: boolean; skillReviewHoldPending?: boolean } };
  'organization.project.ai_analysis_configuration.updated:after': { organization: Organization; project: Project; auditScope: AuditScope; input: { assistantEnabled?: boolean; aiAnalysisEnabled?: boolean; usageReviewsEnabled?: boolean; skillReviewHoldPending?: boolean }; configuration: { assistantEnabled: boolean; reducedSubprocessors: boolean; aiAnalysisEnabled: boolean; usageReviewsEnabled: boolean; skillReviewHoldPending: boolean }; previousConfiguration: { assistantEnabled: boolean; reducedSubprocessors: boolean; aiAnalysisEnabled: boolean; usageReviewsEnabled: boolean; skillReviewHoldPending: boolean } };
  'organization.project.resource_ownership_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { allowApiAccessToConsumerOwnedResources?: boolean, allowMemberAccessToConsumerOwnedResources?: boolean } };
  'organization.project.resource_ownership_configuration.updated:after': { organization: Organization; project: Project; auditScope: AuditScope; input: { allowApiAccessToConsumerOwnedResources?: boolean, allowMemberAccessToConsumerOwnedResources?: boolean }; configuration: { allowApiAccessToConsumerOwnedResources: boolean, allowMemberAccessToConsumerOwnedResources: boolean }; previousConfiguration: { allowApiAccessToConsumerOwnedResources: boolean, allowMemberAccessToConsumerOwnedResources: boolean } };
  'organization.project.skill_sync_configuration.updated:before': { organization: Organization; project: Project; auditScope: AuditScope; input: { skillSyncGitLfsThresholdBytes?: number | null } };
  'organization.project.skill_sync_configuration.updated:after': { organization: Organization; project: Project; previousProject: Project; auditScope: AuditScope; input: { skillSyncGitLfsThresholdBytes?: number | null } };
  'organization.project.brand.updated:before': { organization: Organization; project: Project; brand: AuditProjectBrand; input: { name?: string; imageFileId?: string | null; image?: PrismaJson.EntityImage }; auditScope: AuditScope };
  'organization.project.brand.updated:after': { organization: Organization; project: Project; brand: AuditProjectBrand; previousBrand: AuditProjectBrand; input: { name?: string; imageFileId?: string | null; image?: PrismaJson.EntityImage }; auditScope: AuditScope };
  'organization.project.deleted:before': {
    organization: Organization;
    project: Project;
    source: ResourceDeletionSource;
    verification?: SecretVerification;
    auditScope: AuditScope;
  };
  'organization.project.deleted:after': { organization: Organization; project: AuditProject; auditScope: AuditScope };
  'organization.project.restored:after': { organization: Organization; project: Project; auditScope: AuditScope };
  'organization.project.purged:after': { organization: Organization; project: Project; auditScope: AuditScope };

  'organization.project.instance.created:before': { organization: Organization; project: Project; input: InstanceCreateInput; auditScope: AuditScope };
  'organization.project.instance.created:after': { organization: Organization; project: Project; instance: AuditInstance; input: InstanceCreateInput; auditScope: AuditScope };
  'organization.project.instance.updated:before': { organization: Organization; project: Project; instance: Instance; input: InstanceUpdateInput; auditScope: AuditScope };
  'organization.project.instance.updated:after': { organization: Organization; project: Project; instance: AuditInstance; previousInstance: Instance; input: InstanceUpdateInput; auditScope: AuditScope };
  'organization.project.instance.deleted:before': {
    organization: Organization;
    project: Project;
    instance: Instance;
    source: ResourceDeletionSource;
    verification?: SecretVerification;
    auditScope: AuditScope;
  };
  'organization.project.instance.deleted:after': { organization: Organization; project: Project; instance: AuditInstance; auditScope: AuditScope };
  'organization.project.instance.restored:after': { organization: Organization; project: Project; instance: Instance; auditScope: AuditScope };
  'organization.project.instance.purged:after': { organization: Organization; project: Project; instance: Instance; auditScope: AuditScope };

  'key_provider.imported:before': KeyProviderEventBase & { currentCount: number };
  'key_provider.imported:after': KeyProviderEventBase & { keyProvider: KeyProviderEventKeyProvider };
  'key_provider.managed.created:before': KeyProviderEventBase & { currentCount: number };
  'key_provider.managed.created:after': KeyProviderEventBase & { keyProvider: KeyProviderEventKeyProvider };
  'key_provider.default.set:after': KeyProviderEventBase & { keyProvider: KeyProviderEventKeyProvider };
  'key_provider.validated:after': KeyProviderEventBase & { keyProvider: KeyProviderEventKeyProvider, validation: KeyProviderEventValidation };

  'organization.team.created:before': { organization: Organization; input: { name: string; description?: string }; auditScope: AuditScope };
  'organization.team.created:after': { organization: Organization; team: AuditTeam; input: { name: string; description?: string }; auditScope: AuditScope };
  'organization.team.updated:before': { organization: Organization; team: Team; input: { name?: string; description?: string }; auditScope: AuditScope };
  'organization.team.updated:after': { organization: Organization; team: AuditTeam; previousTeam: Team; input: { name?: string; description?: string }; auditScope: AuditScope };
  'organization.team.deleted:before': { organization: Organization; team: Team; auditScope: AuditScope };
  'organization.team.deleted:after': { organization: Organization; team: AuditTeam; auditScope: AuditScope };

  'organization.team.member.added:before': { organization: Organization; team: Team; actor: OrganizationActor; auditScope: AuditScope };
  'organization.team.member.added:after': { organization: Organization; team: Team; actor: OrganizationActor; member: TeamMember; auditScope: AuditScope };
  'organization.team.member.removed:before': { organization: Organization; team: Team; actor: OrganizationActor; member: TeamMember; auditScope: AuditScope };
  'organization.team.member.removed:after': { organization: Organization; team: Team; actor: OrganizationActor; member: TeamMember; auditScope: AuditScope };

  'organization.team.project.assigned:before': { organization: Organization; team: Team; project: Project; auditScope: AuditScope };
  'organization.team.project.assigned:after': { organization: Organization; team: Team; project: Project; teamProject: TeamProject; auditScope: AuditScope };
  'organization.team.project.unassigned:before': { organization: Organization; team: Team; project: Project; teamProject: TeamProject; auditScope: AuditScope };
  'organization.team.project.unassigned:after': { organization: Organization; team: Team; project: Project; teamProject: TeamProject; auditScope: AuditScope };

  'organization.access_role.created:before': { organization: Organization; auditScope: AuditScope; input: { name: string; description?: string; scopes?: string[]; isAdmin?: boolean; message?: string; } };
  'organization.access_role.created:after': { organization: Organization; auditScope: AuditScope; input: { name: string; description?: string; scopes?: string[]; isAdmin?: boolean; message?: string; }; accessRole: AuditAccessRole };
  'organization.access_role.updated:before': { organization: Organization; auditScope: AuditScope; accessRole: AccessRole; input: { name?: string; description?: string | null; scopes?: string[]; message?: string; } };
  'organization.access_role.updated:after': { organization: Organization; auditScope: AuditScope; accessRole: AuditAccessRole; previousAccessRole: AccessRole; input: { name?: string; description?: string | null; scopes?: string[]; message?: string; } };
  'organization.access_role.deleted:before': { organization: Organization; auditScope: AuditScope; accessRole: AccessRole };
  'organization.access_role.deleted:after': { organization: Organization; auditScope: AuditScope; accessRole: AuditAccessRole };

  'organization.access_policy.created:before': { organization: Organization; auditScope: AuditScope; input: { name: string; description?: string; document: PrismaJson.PolicyDocument; type?: AccessPolicy['type']; message?: string; } };
  'organization.access_policy.created:after': { organization: Organization; auditScope: AuditScope; input: { name: string; description?: string; document: PrismaJson.PolicyDocument; type?: AccessPolicy['type']; message?: string; }; accessPolicy: AuditAccessPolicy };
  'organization.access_policy.updated:before': { organization: Organization; auditScope: AuditScope; accessPolicy: AccessPolicy; input: { name?: string; description?: string | null; document?: PrismaJson.PolicyDocument; message?: string; } };
  'organization.access_policy.updated:after': { organization: Organization; auditScope: AuditScope; accessPolicy: AuditAccessPolicy; previousAccessPolicy: AccessPolicy; input: { name?: string; description?: string | null; document?: PrismaJson.PolicyDocument; message?: string; } };
  'organization.access_policy.deleted:before': { organization: Organization; auditScope: AuditScope; accessPolicy: AccessPolicy };
  'organization.access_policy.deleted:after': { organization: Organization; auditScope: AuditScope; accessPolicy: AuditAccessPolicy };
  'organization.access_policy.assignment.team.created:before': { organization: Organization; team: Team; accessPolicy: AccessPolicy; auditScope: AuditScope };
  'organization.access_policy.assignment.team.created:after': { organization: Organization; team: Team; accessPolicy: AccessPolicy; accessPolicyAssignment: AccessPolicyAssignment; auditScope: AuditScope };
  'organization.access_policy.assignment.team.deleted:before': { organization: Organization; team: Team; accessPolicy: AccessPolicy; accessPolicyAssignment: AccessPolicyAssignment; auditScope: AuditScope };
  'organization.access_policy.assignment.team.deleted:after': { organization: Organization; team: Team; accessPolicy: AccessPolicy; accessPolicyAssignment: AccessPolicyAssignment; auditScope: AuditScope };
  'organization.access_policy.assignment.member.created:before': { organization: Organization; member: OrganizationMember; accessPolicy: AccessPolicy; auditScope: AuditScope };
  'organization.access_policy.assignment.member.created:after': { organization: Organization; member: OrganizationMember; accessPolicy: AccessPolicy; accessPolicyAssignment: AccessPolicyAssignment; auditScope: AuditScope };
  'organization.access_policy.assignment.member.deleted:before': { organization: Organization; member: OrganizationMember; accessPolicy: AccessPolicy; accessPolicyAssignment: AccessPolicyAssignment; auditScope: AuditScope };
  'organization.access_policy.assignment.member.deleted:after': { organization: Organization; member: OrganizationMember; accessPolicy: AccessPolicy; accessPolicyAssignment: AccessPolicyAssignment; auditScope: AuditScope };
  'organization.access_policy.assignment.service_account.created:before': { organization: Organization; serviceAccount: ServiceAccount; accessPolicy: AccessPolicy; auditScope: AuditScope };
  'organization.access_policy.assignment.service_account.created:after': { organization: Organization; serviceAccount: ServiceAccount; accessPolicy: AccessPolicy; accessPolicyAssignment: AccessPolicyAssignment; auditScope: AuditScope };
  'organization.access_policy.assignment.service_account.deleted:before': { organization: Organization; serviceAccount: ServiceAccount; accessPolicy: AccessPolicy; accessPolicyAssignment: AccessPolicyAssignment; auditScope: AuditScope };
  'organization.access_policy.assignment.service_account.deleted:after': { organization: Organization; serviceAccount: ServiceAccount; accessPolicy: AccessPolicy; accessPolicyAssignment: AccessPolicyAssignment; auditScope: AuditScope };

  'billing.plan.created:after': { plan: FabricBillingPlan };
  'billing.plan.updated:after': { plan: FabricBillingPlan };
  'billing.account.created:after': { account: FabricBillingAccount };
  'billing.subscription.updated:after': { subscription: FabricOrganizationSubscription };

  'machine_access.created:before': MachineAccessInput;
  'machine_access.created:after': MachineAccessInput & { machineAccess: MachineAccess };
  'machine_access.updated:before': { machineAccess: MachineAccess; organization: Organization; auditScope: AuditScope };
  'machine_access.updated:after': { machineAccess: MachineAccess; previousMachineAccess: MachineAccess; organization: Organization; auditScope: AuditScope };
  'machine_access.deleted:before': { machineAccess: MachineAccess; organization: Organization; auditScope: AuditScope };
  'machine_access.deleted:after': { machineAccess: MachineAccess; organization: Organization; auditScope: AuditScope };

  'machine_access.api_key.created:before': { machineAccess: MachineAccess; organization: Organization; auditScope: AuditScope; kind: ApiKey['kind'] };
  'machine_access.api_key.created:after': { machineAccess: MachineAccess; apiKey: ApiKey; organization: Organization; auditScope: AuditScope };
  'machine_access.api_key.updated:before': { machineAccess: MachineAccess; apiKey: ApiKey; organization: Organization; auditScope: AuditScope };
  'machine_access.api_key.updated:after': { machineAccess: MachineAccess; apiKey: ApiKey; previousApiKey: ApiKey; organization: Organization; auditScope: AuditScope };
  'machine_access.api_key.revoked:before': { machineAccess: MachineAccess; apiKey: ApiKey; organization: Organization; auditScope: AuditScope };
  'machine_access.api_key.revoked:after': { machineAccess: MachineAccess; apiKey: ApiKey; previousApiKey: ApiKey; organization: Organization; auditScope: AuditScope };
  'machine_access.api_key.rotated:before': { machineAccess: MachineAccess; apiKey: ApiKey; organization: Organization; auditScope: AuditScope };
  'machine_access.api_key.rotated:after': { machineAccess: MachineAccess; apiKey: ApiKey; previousApiKey: ApiKey; organization: Organization; auditScope: AuditScope };
  'machine_access.api_key.expired:before': { machineAccess: MachineAccess; apiKey: ApiKey; organization: Organization; auditScope: AuditScope };
  'machine_access.api_key.expired:after': { machineAccess: MachineAccess; apiKey: ApiKey; previousApiKey: ApiKey; organization: Organization; auditScope: AuditScope };
  'machine_access.api_key:revealed': { machineAccess: MachineAccess; apiKey: ApiKey; organization: Organization; auditScope: AuditScope };

  'machine_access.secret.requested:before': { secretType: 'api_key' | 'service_account_client_secret'; instance: Instance | null; verification: SecretVerification; auditScope?: AuditScope };

  'outpost.created:before': { organization: Organization; input: { name: string; description?: string }; auditScope: AuditScope };
  'outpost.created:after': { organization: Organization; input: { name: string; description?: string }; auditScope: AuditScope; outpost: Outpost };
  'outpost.updated:before': { outpost: Outpost; organization: Organization; input: { name?: string; description?: string }; auditScope: AuditScope };
  'outpost.updated:after': { outpost: Outpost; previousOutpost: Outpost; organization: Organization; input: { name?: string; description?: string }; auditScope: AuditScope };
  'outpost.disabled:before': { outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost.disabled:after': { outpost: Outpost; previousOutpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost.enabled:before': { outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost.enabled:after': { outpost: Outpost; previousOutpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost.deleted:before': { outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost.deleted:after': { outpost: Outpost; previousOutpost: Outpost; organization: Organization; auditScope: AuditScope };

  'outpost_access.updated:before': { outpost: Outpost; organization: Organization; grants: { instanceId: string; services: string[] }[]; auditScope: AuditScope };
  'outpost_access.updated:after': { outpost: Outpost; organization: Organization; grants: { instanceId: string; services: string[] }[]; auditScope: AuditScope; access: (OutpostAccess & { project: Project; instance: Instance; organization: Organization; outpost: Outpost })[] };

  'outpost_credential.created:before': { outpost: Outpost; organization: Organization; input: { name: string; expiresAt?: Date }; auditScope: AuditScope };
  'outpost_credential.created:after': { outpost: Outpost; organization: Organization; input: { name: string; expiresAt?: Date }; auditScope: AuditScope; credential: OutpostCredential };
  'outpost_credential.disabled:before': { credential: OutpostCredential; outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost_credential.disabled:after': { credential: OutpostCredential; previousCredential: OutpostCredential; outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost_credential.deleted:before': { credential: OutpostCredential; outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost_credential.deleted:after': { credential: OutpostCredential; previousCredential: OutpostCredential; outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost_credential.expired:before': { credential: OutpostCredential; outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost_credential.expired:after': { credential: OutpostCredential; previousCredential: OutpostCredential; outpost: Outpost; organization: Organization; auditScope: AuditScope };

  'outpost_instance.registered:before': { outpost: Outpost; credential: OutpostCredential; organization: Organization; input: { identifier: string; requestedServices: OutpostRequestedService[] }; auditScope: AuditScope };
  'outpost_instance.registered:after': { instance: OutpostInstance; previousInstance: OutpostInstance | null; services: OutpostInstanceService[]; outpost: Outpost; credential: OutpostCredential; organization: Organization; input: { identifier: string; requestedServices: OutpostRequestedService[] }; auditScope: AuditScope };
  'outpost_instance.key_rotated:after': { instance: OutpostInstance; previousInstance: OutpostInstance; outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost_instance.deactivated:after': { instance: OutpostInstance; previousInstance: OutpostInstance; outpost: Outpost; organization: Organization; auditScope: AuditScope };
  'outpost_instance.pruned:after': { instance: OutpostInstance; outpost: Outpost; organization: Organization; deleted: { events: number; keyRotations: number }; auditScope: AuditScope };
  'outpost_instance.deleted:after': { instance: OutpostInstance; outpost: Outpost; organization: Organization; auditScope: AuditScope };

  'outpost_token_key_pair.created:after': { keyPair: OutpostTokenKeyPair; organization: Organization; auditScope: AuditScope };
  'outpost_token_key_pair.replaced:after': { keyPair: OutpostTokenKeyPair; previousKeyPair: OutpostTokenKeyPair; organization: Organization; auditScope: AuditScope };
  'outpost_token_key_pair.expired:after': { keyPair: OutpostTokenKeyPair; previousKeyPair: OutpostTokenKeyPair; organization: Organization; auditScope: AuditScope };

  'machine_access.oauth_application.created:before': { organization: Organization | null; auditScope: AuditScope | null; input: OAuthApplicationCreateInput; serverSideMachineAccess: MachineAccess | null; };
  'machine_access.oauth_application.created:after': { organization: Organization | null; auditScope: AuditScope | null; input: OAuthApplicationCreateInput; serverSideMachineAccess: MachineAccess | null; oauthApplication: OAuthApplication; };
  'machine_access.oauth_application.updated:before': { oauthApplication: OAuthApplication; organization: Organization | null; auditScope: AuditScope | null; input: OAuthApplicationUpdateInput; };
  'machine_access.oauth_application.updated:after': { oauthApplication: OAuthApplication; previousOAuthApplication: OAuthApplication; organization: Organization | null; auditScope: AuditScope | null; input: OAuthApplicationUpdateInput; };
  'machine_access.oauth_application.archived:before': { oauthApplication: OAuthApplication; organization: Organization | null; auditScope: AuditScope | null; };
  'machine_access.oauth_application.archived:after': { oauthApplication: OAuthApplication; organization: Organization | null; auditScope: AuditScope | null; };
  'machine_access.oauth_application.client_secret.create:after': { oauthApplication: OAuthApplication; oauthApplicationClientSecret: OAuthApplicationClientSecret; auditScope?: AuditScope | null };
  'machine_access.oauth_application.client_secret.revoked:after': { oauthApplication: OAuthApplication; oauthApplicationClientSecret: OAuthApplicationClientSecret; auditScope?: AuditScope | null };

  'machine_access.oauth_installation.created:before': { oauthApplication: OAuthApplication; organization: Organization; auditScope?: AuditScope };
  'machine_access.oauth_installation.created:after': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope };
  'machine_access.oauth_installation.updated:before': { oauthApplication: OAuthApplication; organization: Organization; auditScope?: AuditScope };
  'machine_access.oauth_installation.updated:after': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; previousOAuthInstallation: OAuthInstallation; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope };
  'machine_access.oauth_installation.revoked:before': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; organization: Organization; auditScope: AuditScope };
  'machine_access.oauth_installation.revoked:after': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; previousOAuthInstallation: OAuthInstallation; organization: Organization; appActor: OrganizationActor | null; auditScope: AuditScope };

  'machine_access.oauth_authorization.created:before': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; organization: Organization; auditScope?: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };
  'machine_access.oauth_authorization.created:after': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };
  'machine_access.oauth_authorization.updated:before': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; organization: Organization; auditScope?: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };
  'machine_access.oauth_authorization.updated:after': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; previousOAuthAuthorization: OAuthAuthorization; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };
  'machine_access.oauth_authorization.revoked:before': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; organization: Organization; appActor: OrganizationActor | null; auditScope: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };
  'machine_access.oauth_authorization.revoked:after': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; previousOAuthAuthorization: OAuthAuthorization; organization: Organization; appActor: OrganizationActor | null; auditScope: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };

  'machine_access.oauth_authorization_request.accepted:before': { oauthApplication: OAuthApplication; oauthAuthorizationRequest: OAuthAuthorizationRequestWithRelations; organization: Organization; member?: OrganizationMember | null; auditScope: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };
  'machine_access.oauth_authorization_request.accepted:after': { oauthApplication: OAuthApplication; oauthAuthorizationRequest: OAuthAuthorizationRequestWithRelations; previousOAuthAuthorizationRequest: OAuthAuthorizationRequestWithRelations; organization: Organization; member?: OrganizationMember | null; auditScope: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };
  'machine_access.oauth_authorization_request.denied:before': { oauthApplication: OAuthApplication; oauthAuthorizationRequest: OAuthAuthorizationRequestWithRelations; organization: Organization; member?: OrganizationMember | null; auditScope: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };
  'machine_access.oauth_authorization_request.denied:after': { oauthApplication: OAuthApplication; oauthAuthorizationRequest: OAuthAuthorizationRequestWithRelations; previousOAuthAuthorizationRequest: OAuthAuthorizationRequestWithRelations; organization: Organization; member?: OrganizationMember | null; auditScope: AuditScope; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType };

  'machine_access.oauth_token.created:before': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope };
  'machine_access.oauth_token.created:after': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; oauthToken: OAuthToken; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope };
  'machine_access.oauth_token.refreshed:before': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; oauthToken: OAuthToken; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope };
  'machine_access.oauth_token.refreshed:after': { oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; oauthToken: OAuthToken; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope };

  'machine_access.service_account.created:before': { organization: Organization; auditScope: AuditScope; input: ServiceAccountCreateInput; portal?: Portal | null; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType; };
  'machine_access.service_account.created:after': { organization: Organization; auditScope: AuditScope; input: ServiceAccountCreateInput; serviceAccount: AuditServiceAccount; oauthApplication: AuditOAuthApplication; portal?: Portal | null; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType; };
  'machine_access.service_account.updated:before': { serviceAccount: ServiceAccount; oauthApplication: OAuthApplication; organization: Organization; auditScope: AuditScope; input: ServiceAccountUpdateInput; portal?: Portal | null; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType; };
  'machine_access.service_account.updated:after': { serviceAccount: AuditServiceAccount; previousServiceAccount: AuditServiceAccount; oauthApplication: AuditOAuthApplication; organization: Organization; auditScope: AuditScope; input: ServiceAccountUpdateInput; portal?: Portal | null; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType; };
  'machine_access.service_account.archived:before': { serviceAccount: ServiceAccount; oauthApplication: OAuthApplication; organization: Organization; auditScope: AuditScope; portal?: Portal | null; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType; };
  'machine_access.service_account.archived:after': { serviceAccount: AuditServiceAccount; oauthApplication: AuditOAuthApplication; organization: Organization; auditScope: AuditScope; portal?: Portal | null; consumerProfile?: ConsumerProfile | null; subjectType?: OAuthSubjectType; };
  'machine_access.service_account_credential.created:before': { serviceAccount: ServiceAccount; oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope };
  'machine_access.service_account_credential.created:after': { serviceAccount: ServiceAccount; serviceAccountCredential: ServiceAccountCredential; oauthApplication: OAuthApplication; oauthInstallation: OAuthInstallation; oauthAuthorization: OAuthAuthorization; organization: Organization; appActor: OrganizationActor | null; auditScope?: AuditScope };

  'portal.created:before': { organization: Organization; instance: Instance; context: Context; auditScope: AuditScope; isDefaultPortal: boolean; automatic?: boolean; input: { name: string; description?: string; sessionExpiryTimeInSeconds?: number; } };
  'portal.created:after': { organization: Organization; instance: Instance; portal: AuditPortal; context: Context; auditScope: AuditScope; input: { name: string; description?: string; sessionExpiryTimeInSeconds?: number; } };
  'portal.updated:before': { portal: Portal; auditScope: AuditScope; input: { name?: string; description?: string; sessionExpiryTimeInSeconds?: number; } };
  'portal.updated:after': { portal: AuditPortal; previousPortal: AuditPortal; auditScope: AuditScope; input: { name?: string; description?: string; sessionExpiryTimeInSeconds?: number; } };
  'portal.archived:before': { portal: Portal; auditScope: AuditScope };
  'portal.archived:after': { portal: AuditPortal; auditScope: AuditScope };

  'workspace.created:before':
    | { organization: Organization }
    | { portal: Portal }
    | { enterprise: FabricEnterprise };
  'workspace.created:after':
    | { workspace: Workspace; organization: Organization }
    | { workspace: Workspace; portal: Portal }
    | { workspace: Workspace; enterprise: FabricEnterprise };
  'workspace.updated:before':
    | { workspace: Workspace; organization: Organization }
    | { workspace: Workspace; portal: Portal }
    | { workspace: Workspace; enterprise: FabricEnterprise };
  'workspace.updated:after':
    | { workspace: Workspace; organization: Organization }
    | { workspace: Workspace; portal: Portal }
    | { workspace: Workspace; enterprise: FabricEnterprise };
  'workspace.deleted:before':
    | { workspace: Workspace; organization: Organization }
    | { workspace: Workspace; portal: Portal }
    | { workspace: Workspace };
  'workspace.deleted:after':
    | { workspace: Workspace; organization: Organization }
    | { workspace: Workspace; portal: Portal }
    | { workspace: Workspace };

  'workspace_profile.created:before':
    | { consumerProfile: ConsumerProfile }
    | { organizationMember: OrganizationMember }
    | { enterpriseMember: FabricEnterpriseMember };
  'workspace_profile.created:after':
    | { workspaceProfile: WorkspaceProfile; consumerProfile: ConsumerProfile }
    | { workspaceProfile: WorkspaceProfile; organizationMember: OrganizationMember }
    | { workspaceProfile: WorkspaceProfile; enterpriseMember: FabricEnterpriseMember };
  'workspace_profile.updated:before':
    | { workspaceProfile: WorkspaceProfile; consumerProfile: ConsumerProfile }
    | { workspaceProfile: WorkspaceProfile; organizationMember: OrganizationMember }
    | { workspaceProfile: WorkspaceProfile; enterpriseMember: FabricEnterpriseMember };
  'workspace_profile.updated:after':
    | { workspaceProfile: WorkspaceProfile; consumerProfile: ConsumerProfile }
    | { workspaceProfile: WorkspaceProfile; organizationMember: OrganizationMember }
    | { workspaceProfile: WorkspaceProfile; enterpriseMember: FabricEnterpriseMember };
  'workspace_profile.deleted:before':
    | { workspaceProfile: WorkspaceProfile; consumerProfile: ConsumerProfile }
    | { workspaceProfile: WorkspaceProfile; organizationMember: OrganizationMember }
    | { workspaceProfile: WorkspaceProfile; enterpriseMember: FabricEnterpriseMember };
  'workspace_profile.deleted:after':
    | { workspaceProfile: WorkspaceProfile; consumerProfile: ConsumerProfile }
    | { workspaceProfile: WorkspaceProfile; organizationMember: OrganizationMember }
    | { workspaceProfile: WorkspaceProfile; enterpriseMember: FabricEnterpriseMember };

  'workspace_group.created:before':
    | { team: Team }
    | { consumerGroup: ConsumerGroup };
  'workspace_group.created:after':
    | { workspaceGroup: WorkspaceGroup; team: Team }
    | { workspaceGroup: WorkspaceGroup; consumerGroup: ConsumerGroup };
  'workspace_group.updated:before':
    | { workspaceGroup: WorkspaceGroup; team: Team }
    | { workspaceGroup: WorkspaceGroup; consumerGroup: ConsumerGroup };
  'workspace_group.updated:after':
    | { workspaceGroup: WorkspaceGroup; team: Team }
    | { workspaceGroup: WorkspaceGroup; consumerGroup: ConsumerGroup };
  'workspace_group.deleted:before':
    | { workspaceGroup: WorkspaceGroup; team: Team }
    | { workspaceGroup: WorkspaceGroup; consumerGroup: ConsumerGroup };
  'workspace_group.deleted:after':
    | { workspaceGroup: WorkspaceGroup; team: Team }
    | { workspaceGroup: WorkspaceGroup; consumerGroup: ConsumerGroup };

  'workspace_policy.created:before': { accessPolicy: AccessPolicy } | { enterpriseId: string; role: FabricEnterpriseMemberRole };
  'workspace_policy.created:after': { workspacePolicy: WorkspacePolicy; accessPolicy: AccessPolicy } | { workspacePolicy: WorkspacePolicy; enterpriseId: string; role: FabricEnterpriseMemberRole };
  'workspace_policy.updated:before': { workspacePolicy: WorkspacePolicy; accessPolicy: AccessPolicy } | { workspacePolicy: WorkspacePolicy; enterpriseId: string; role: FabricEnterpriseMemberRole };
  'workspace_policy.updated:after': { workspacePolicy: WorkspacePolicy; accessPolicy: AccessPolicy } | { workspacePolicy: WorkspacePolicy; enterpriseId: string; role: FabricEnterpriseMemberRole };
  'workspace_policy.deleted:before': { workspacePolicy: WorkspacePolicy; };
  'workspace_policy.deleted:after': { workspacePolicy: WorkspacePolicy; };

  'workspace_group_assignment.created:before':
    | { workspaceGroup: WorkspaceGroup; workspaceProfile: WorkspaceProfile; teamMember: TeamMember }
    | { workspaceGroup: WorkspaceGroup; workspaceProfile: WorkspaceProfile; consumerGroup: ConsumerGroup; consumerProfileGroup: ConsumerProfileGroup };
  'workspace_group_assignment.created:after':
    | { workspaceGroup: WorkspaceGroup; workspaceProfile: WorkspaceProfile; teamMember: TeamMember; workspaceGroupAssignment: WorkspaceGroupAssignment }
    | { workspaceGroup: WorkspaceGroup; workspaceProfile: WorkspaceProfile; consumerGroup: ConsumerGroup; consumerProfileGroup: ConsumerProfileGroup; workspaceGroupAssignment: WorkspaceGroupAssignment };
  'workspace_group_assignment.deleted:before':
    | { workspaceGroup: WorkspaceGroup; workspaceProfile: WorkspaceProfile; workspaceGroupAssignment: WorkspaceGroupAssignment }
    | { workspaceGroup: WorkspaceGroup; workspaceProfile: WorkspaceProfile; consumerGroup: ConsumerGroup; };
  'workspace_group_assignment.deleted:after':
    | { workspaceGroup: WorkspaceGroup; workspaceProfile: WorkspaceProfile; workspaceGroupAssignment: WorkspaceGroupAssignment }
    | { workspaceGroup: WorkspaceGroup; workspaceProfile: WorkspaceProfile; consumerGroup: ConsumerGroup; };

  'workspace_policy_assignment.created:before':
    | { accessPolicyAssignment: AccessPolicyAssignment; workspacePolicy: WorkspacePolicy; workspaceGroup?: WorkspaceGroup; workspaceProfile?: WorkspaceProfile }
    | { enterpriseMember: FabricEnterpriseMember; workspacePolicy: WorkspacePolicy; workspaceProfile?: WorkspaceProfile };
  'workspace_policy_assignment.created:after':
    | { accessPolicyAssignment: AccessPolicyAssignment; workspacePolicy: WorkspacePolicy; workspacePolicyAssignment: WorkspacePolicyAssignment; workspaceGroup?: WorkspaceGroup; workspaceProfile?: WorkspaceProfile }
    | { enterpriseMember: FabricEnterpriseMember; workspacePolicy: WorkspacePolicy; workspacePolicyAssignment: WorkspacePolicyAssignment; workspaceProfile?: WorkspaceProfile };
  'workspace_policy_assignment.deleted:before': { workspacePolicy: WorkspacePolicy; workspacePolicyAssignment: WorkspacePolicyAssignment; workspaceGroup?: WorkspaceGroup; workspaceProfile?: WorkspaceProfile };
  'workspace_policy_assignment.deleted:after': { workspacePolicy: WorkspacePolicy; workspacePolicyAssignment: WorkspacePolicyAssignment; workspaceGroup?: WorkspaceGroup; workspaceProfile?: WorkspaceProfile };

  'consumer.profile.created:before': { surface: ConsumerSurface; automatic?: boolean };
  'consumer.profile.created:after': { consumerProfile: AuditConsumerProfile, surface: ConsumerSurface, auditScope: AuditScope };
  'consumer.profile.updated:before': { consumerProfile: ConsumerProfile, surface: ConsumerSurface };
  'consumer.profile.updated:after': { consumerProfile: AuditConsumerProfile, previousConsumerProfile: AuditConsumerProfile, surface: ConsumerSurface, auditScope: AuditScope };
  'consumer.profile.deleted:before': { consumerProfile: ConsumerProfile, surface: ConsumerSurface };
  'consumer.profile.deleted:after': { consumerProfile: AuditConsumerProfile, surface: ConsumerSurface, auditScope: AuditScope };
  'consumer.profile.group.added:before': { consumerProfile: ConsumerProfile, consumerGroup: ConsumerGroup };
  'consumer.profile.group.added:after': { consumerProfile: ConsumerProfile, consumerGroup: ConsumerGroup, consumerProfileGroup: ConsumerProfileGroup, auditScope: AuditScope };
  'consumer.profile.group.removed:before': { consumerProfile: ConsumerProfile, consumerGroup: ConsumerGroup, consumerProfileGroup: ConsumerProfileGroup };
  'consumer.profile.group.removed:after': { consumerProfile: ConsumerProfile, consumerGroup: ConsumerGroup, consumerProfileGroup: ConsumerProfileGroup, auditScope: AuditScope };

  'consumer.created:after': { consumer: Consumer; instanceConsumer: InstanceConsumer };
  'consumer.updated:after': { consumer: Consumer };
  'consumer.deleted:after': { consumerId: string };

  'consumer.identity.created:after': { instanceConsumer: AuditInstanceConsumer; auditScope: AuditScope };
  'consumer.identity.updated:after': { instanceConsumer: AuditInstanceConsumer; previousInstanceConsumer: AuditInstanceConsumer; auditScope: AuditScope };

  'consumer.session.created:after': { consumerSession: AuditConsumerSession; auditScope: AuditScope };
  'consumer.session.revoked:after': { consumerSession: AuditConsumerSession; auditScope: AuditScope };
  'consumer.device.enrolled:after': { consumerDevice: AuditConsumerDevice; auditScope: AuditScope };
  'consumer.device.updated:after': { consumerDevice: AuditConsumerDevice; previousConsumerDevice: AuditConsumerDevice; auditScope: AuditScope };
  'consumer.device.ended:after': { consumerDevice: AuditConsumerDevice; previousConsumerDevice: AuditConsumerDevice; auditScope: AuditScope };
  'consumer.device.detections.changed:after': { consumerDevice: AuditConsumerDevice; added: string[]; removed: string[]; auditScope: AuditScope };
  'consumer.device_settings.updated:after': { consumerDeviceSettings: ConsumerDeviceSettings; previousConsumerDeviceSettings: ConsumerDeviceSettings | null; auditScope: AuditScope };

  'ai_tool.policy.updated:after': { aiToolPolicy: AiToolPolicy; previousAiToolPolicy: AiToolPolicy | null; auditScope: AuditScope };

  'agent_tracking.ingest_token.created:after': { ingestToken: AuditAgentTrackingIngestToken; replacedIngestTokenIds: string[]; auditScope: AuditScope };

  'agent_tracking.ingest_source.created:before': { organization: Organization; instance: Instance; input: { name: string; clientFamily: string }; auditScope: AuditScope };
  'agent_tracking.ingest_source.created:after': { ingestSource: AuditAgentTrackingIngestSource; auditScope: AuditScope };
  'agent_tracking.ingest_source.revoked:after': { ingestSource: AuditAgentTrackingIngestSource; previousIngestSource: AuditAgentTrackingIngestSource; auditScope: AuditScope };
  'agent_tracking.ingest_source.rotated:before': { ingestSource: AuditAgentTrackingIngestSource; auditScope: AuditScope };
  'agent_tracking.ingest_source.rotated:after': { ingestSource: AuditAgentTrackingIngestSource; previousIngestSource: AuditAgentTrackingIngestSource; auditScope: AuditScope };

  'agent_tracking.view.created:before': { organization: Organization; instance: Instance; input: AgentTrackingViewInput & { page: string }; auditScope: AuditScope };
  'agent_tracking.view.created:after': { view: AuditAgentTrackingView; auditScope: AuditScope };
  'agent_tracking.view.updated:before': { view: AuditAgentTrackingView; input: AgentTrackingViewInput; auditScope: AuditScope };
  'agent_tracking.view.updated:after': { view: AuditAgentTrackingView; previousView: AuditAgentTrackingView; auditScope: AuditScope };
  'agent_tracking.view.deleted:before': { view: AuditAgentTrackingView; auditScope: AuditScope };
  'agent_tracking.view.deleted:after': { view: AuditAgentTrackingView; previousView: AuditAgentTrackingView; auditScope: AuditScope };

  'agent_tracking.settings.updated:before': { organization: Organization; project?: Project; instance?: Instance; input: AgentTrackingSettingsInput; auditScope: AuditScope };
  'agent_tracking.settings.updated:after': { settings: AgentTrackingSettingsValues; previousSettings: AgentTrackingSettingsValues; auditScope: AuditScope };

  'consumer.surface.created:after': { organization: Organization; instance: Instance; consumerSurface: ConsumerSurface; auditScope: AuditScope };
  'consumer.surface.updated:after': { consumerSurface: ConsumerSurface; previousConsumerSurface: ConsumerSurface; auditScope: AuditScope };
  'consumer.surface.archived:after': { consumerSurface: ConsumerSurface; auditScope: AuditScope };

  'consumer.group.created:before': { consumerSurface: ConsumerSurface, input: { name: string; description?: string; ssoGroupIds?: string[]; isDefault?: boolean } };
  'consumer.group.created:after': { consumerSurface: ConsumerSurface, consumerGroup: ConsumerGroup, auditScope: AuditScope, input: { name: string; description?: string; ssoGroupIds?: string[]; isDefault?: boolean } };
  'consumer.group.updated:before': { consumerGroup: ConsumerGroup, input: { name?: string; description?: string; ssoGroupIds?: string[]; isDefault?: boolean } };
  'consumer.group.updated:after': { consumerSurface: ConsumerSurface, consumerGroup: ConsumerGroup, previousConsumerGroup: ConsumerGroup, auditScope: AuditScope, input: { name?: string; description?: string; ssoGroupIds?: string[]; isDefault?: boolean } };
  'consumer.group.archived:before': { organization: Organization, consumerGroup: ConsumerGroup };
  'consumer.group.archived:after': { organization: Organization, consumerSurface: ConsumerSurface, consumerGroup: ConsumerGroup, auditScope: AuditScope };

  'consumer.invite.created:before': { consumerProfile: ConsumerProfile, consumerSurface: ConsumerSurface, performedBy: OrganizationActor };
  'consumer.invite.created:after': { consumerInvite: ConsumerInvite, consumerProfile: ConsumerProfile, consumerSurface: ConsumerSurface, performedBy: OrganizationActor, auditScope: AuditScope };
  'consumer.invite.updated:before': { consumerProfile: ConsumerProfile, consumerSurface: ConsumerSurface, performedBy: OrganizationActor, consumerInviteId: string };
  'consumer.invite.updated:after': { consumerInvite: ConsumerInvite, consumerProfile: ConsumerProfile, consumerSurface: ConsumerSurface, performedBy: OrganizationActor, auditScope?: AuditScope };
  'consumer.invite.deleted:after': { consumerInvite: ConsumerInvite, consumerProfile: ConsumerProfile, consumerSurface: ConsumerSurface, auditScope: AuditScope };

  'consumer.access.created:after': { consumerAccess: AuditConsumerAccess; auditScope: AuditScope };
  'consumer.access.updated:after': { consumerAccess: AuditConsumerAccess; previousConsumerAccess: AuditConsumerAccess; auditScope: AuditScope };
  'consumer.access.deleted:after': { consumerAccess: AuditConsumerAccess; auditScope: AuditScope };

  'consumer.access_listing.created:after': { consumerAccessListing: AuditConsumerAccessListing; auditScope: AuditScope };
  'consumer.access_listing.updated:after': { consumerAccessListing: AuditConsumerAccessListing; previousConsumerAccessListing: AuditConsumerAccessListing; auditScope: AuditScope };
  'consumer.access_listing.deleted:after': { consumerAccessListing: AuditConsumerAccessListing; auditScope: AuditScope };

  'consumer.access_request.created:after': { consumerAccessRequest: AuditConsumerAccessRequest; auditScope: AuditScope };
  'consumer.access_request.reviewed:after': { consumerAccessRequest: AuditConsumerAccessRequest; previousConsumerAccessRequest: AuditConsumerAccessRequest; auditScope: AuditScope };

  'workspace_invite.created:before':
    | { consumerInvite: ConsumerInvite }
    | { organizationInvite: OrganizationInvite }
    | { enterpriseInvite: FabricEnterpriseInvite };
  'workspace_invite.created:after':
    | { workspaceInvite: WorkspaceInvite; consumerInvite: ConsumerInvite }
    | { workspaceInvite: WorkspaceInvite; organizationInvite: OrganizationInvite }
    | { workspaceInvite: WorkspaceInvite; enterpriseInvite: FabricEnterpriseInvite };
  'workspace_invite.updated:before':
    | { workspaceInvite: WorkspaceInvite; consumerInvite: ConsumerInvite }
    | { workspaceInvite: WorkspaceInvite; organizationInvite: OrganizationInvite }
    | { workspaceInvite: WorkspaceInvite; enterpriseInvite: FabricEnterpriseInvite };
  'workspace_invite.updated:after':
    | { workspaceInvite: WorkspaceInvite; consumerInvite: ConsumerInvite }
    | { workspaceInvite: WorkspaceInvite; organizationInvite: OrganizationInvite }
    | { workspaceInvite: WorkspaceInvite; enterpriseInvite: FabricEnterpriseInvite };
  'workspace_invite.deleted:before':
    | { workspaceInvite: WorkspaceInvite; organizationInvite: OrganizationInvite }
    | { workspaceInvite: WorkspaceInvite; enterpriseInvite: FabricEnterpriseInvite };
  'workspace_invite.deleted:after':
    | { workspaceInvite: WorkspaceInvite; organizationInvite: OrganizationInvite }
    | { workspaceInvite: WorkspaceInvite; enterpriseInvite: FabricEnterpriseInvite };


  'consumer.provider.deployed:before': { instance: Instance; auditScope: AuditScope };
  'consumer.provider.deployed:after': { instance: Instance; auditScope: AuditScope; deployment: AuditConsumerProviderDeployment };
  'consumer.provider.reconnected:after': { instance: Instance; auditScope: AuditScope; deployment: AuditConsumerProviderDeployment; previousDeployment: AuditConsumerProviderDeployment };

  'consumer.surface_provider_group.created:after': { auditScope: AuditScope; consumerSurface: ConsumerSurface; consumerSurfaceProviderGroup: AuditConsumerSurfaceProviderGroup };
  'consumer.surface_provider_group.updated:after': { auditScope: AuditScope; consumerSurface: ConsumerSurface; consumerSurfaceProviderGroup: AuditConsumerSurfaceProviderGroup; previousConsumerSurfaceProviderGroup: AuditConsumerSurfaceProviderGroup };
  'consumer.surface_provider_group.deleted:after': { auditScope: AuditScope; consumerSurface: ConsumerSurface; consumerSurfaceProviderGroup: AuditConsumerSurfaceProviderGroup };
  'consumer.surface_provider_group.listing.added:after': { auditScope: AuditScope; consumerSurfaceProviderGroup: AuditConsumerSurfaceProviderGroup; consumerAccessListing: { id: string } };
  'consumer.surface_provider_group.listing.removed:after': { auditScope: AuditScope; consumerSurfaceProviderGroup: AuditConsumerSurfaceProviderGroup; consumerAccessListing: { id: string } };

  'integration_setup_session.created:before': { instance: Instance };
  'integration_setup_session.created:after': { instance: Instance; setupSession: SubspaceIntegrationSetupSession; binding: { id: string }; consumerSurface: ConsumerSurface; consumerProfile: ConsumerProfile; providerTemplate: ProviderTemplate; auditScope: AuditScope };

  'magic_mcp.server.created:before': { organization: Organization; instance: Instance };
  'magic_mcp.server.created:after': { organization: Organization; instance: Instance; magicMcpServer: MagicMcpServer; auditScope: AuditScope };
  'magic_mcp.server.updated:after': { instance: Instance; magicMcpServer: MagicMcpServer; previousMagicMcpServer: MagicMcpServer; auditScope: AuditScope };
  'magic_mcp.server.archived:after': { organization: Organization; instance: Instance; magicMcpServer: MagicMcpServer; auditScope: AuditScope };
  'magic_mcp.endpoint.created:before': { instance: Instance };
  'magic_mcp.endpoint.created:after': { instance: Instance; magicMcpEndpoint: AuditMagicMcpEndpoint; auditScope: AuditScope };
  'magic_mcp.endpoint.updated:after': { instance: Instance; magicMcpEndpoint: AuditMagicMcpEndpoint; previousMagicMcpEndpoint: AuditMagicMcpEndpoint; auditScope: AuditScope };
  'magic_mcp.endpoint.archived:after': { instance: Instance; magicMcpEndpoint: AuditMagicMcpEndpoint; auditScope: AuditScope };
  'magic_mcp.endpoint.servers.modified:after': { magicMcpEndpoint: AuditMagicMcpEndpoint; auditScope: AuditScope } & MagicMcpServerMembershipFabricChange;

  'magic_mcp.group.created:after': { instance: Instance; magicMcpGroup: AuditMagicMcpGroup; auditScope: AuditScope };
  'magic_mcp.group.updated:after': { instance: Instance; magicMcpGroup: AuditMagicMcpGroup; previousMagicMcpGroup: AuditMagicMcpGroup; auditScope: AuditScope };
  'magic_mcp.group.deleted:after': { magicMcpGroup: AuditMagicMcpGroup; auditScope: AuditScope };
  'magic_mcp.group.servers.modified:after': { magicMcpGroup: AuditMagicMcpGroup; auditScope: AuditScope } & MagicMcpServerMembershipFabricChange;

  'magic_mcp.token.created:before': { instance: Instance };
  'magic_mcp.token.created:after': { instance: Instance; magicMcpToken: AuditMagicMcpToken; auditScope: AuditScope };
  'magic_mcp.token.updated:after': { magicMcpToken: AuditMagicMcpToken; previousMagicMcpToken: AuditMagicMcpToken; auditScope: AuditScope };
  'magic_mcp.token.rotated:after': { magicMcpToken: AuditMagicMcpToken; auditScope: AuditScope };
  'magic_mcp.token.deleted:after': { magicMcpToken: AuditMagicMcpToken; auditScope: AuditScope };

  'magic_mcp.provider_template.created:after': { organization: Organization; instance: Instance; providerTemplate: ProviderTemplate; auditScope: AuditScope };
  'magic_mcp.provider_template.updated:after': { instance: Instance; providerTemplate: ProviderTemplate; previousProviderTemplate: ProviderTemplate; auditScope: AuditScope };
  'magic_mcp.provider_template.archived:after': { instance: Instance; providerTemplate: ProviderTemplate; auditScope: AuditScope };

  'skill.requested:after': {
    instanceOid: bigint;
    sessionOid: bigint;
    method: 'skills/list' | 'skills/get' | 'resources/directory/read' | 'resources/read';
    succeeded: boolean;
  };
  'skill.created:before': { instance: Instance };
  'skill.created:after': { instance: Instance; skill: Skill };
  'skill.updated:after': { instance: Instance; skill: Skill };
  'skill.archived:after': { instance: Instance; skill: Skill };
  'skill.deleted:after': { instance: Instance; skill: Skill };
  'skill.version.created:after': { skillId: string; skillVersionId: string };
  'skill.import.item.completed:after': { skillImportId: string; skillId: string };

  'skill.plugin.created:before': { organization: Organization; instance: Instance };
  'skill.plugin.created:after': { organization: Organization; instance: Instance; skillPlugin: SkillPlugin };
  'skill.plugin.updated:after': { organization: Organization; instance: Instance; skillPlugin: SkillPlugin };
  'skill.plugin.archived:after': { organization: Organization; instance: Instance; skillPlugin: SkillPlugin };
  'skill.plugin.deleted:after': { organization: Organization; instance: Instance; skillPlugin: SkillPlugin };
  'skill.plugin.slug.reassigned:after': { skillPlugin: SkillPlugin; previousSlug: string };

  'skill.marketplace.created:before': { organization: Organization; instance: Instance };
  'skill.marketplace.created:after': { organization: Organization; instance: Instance; skillMarketplace: SkillMarketplace };
  'skill.marketplace.archived:after': { organization: Organization; instance: Instance; skillMarketplace: SkillMarketplace };
  'skill.marketplace.deleted:after': { organization: Organization; instance: Instance; skillMarketplace: SkillMarketplace };

  'skill.audit.created:after': { auditScope: AuditScope; skill: Skill; parentSkillId: string | null; parentSkillTemplateId: string | null; cloneType: 'fork' | 'duplicate' | null };
  'skill.audit.updated:after': { auditScope: AuditScope; skill: Skill; previousSkill: Skill };
  'skill.audit.archived:after': { auditScope: AuditScope; skill: Skill };
  'skill.audit.shared:after': { auditScope: AuditScope; skill: Skill; shares: AuditSkillShare[] };

  'skill.plugin.audit.created:after': { auditScope: AuditScope; skillPlugin: SkillPlugin; skillGroupId?: string | null };
  'skill.plugin.audit.updated:after': { auditScope: AuditScope; skillPlugin: SkillPlugin; previousSkillPlugin: SkillPlugin; skillGroupId?: string | null; previousSkillGroupId?: string | null };
  'skill.plugin.audit.archived:after': { auditScope: AuditScope; skillPlugin: SkillPlugin };
  'skill.plugin.audit.skill_added:after': { auditScope: AuditScope; skillPlugin: SkillPlugin; skillId: string; pluginSkillSlug: string };
  'skill.plugin.audit.skill_removed:after': { auditScope: AuditScope; skillPlugin: SkillPlugin; skillId: string; pluginSkillSlug: string };

  'skill.marketplace.audit.created:after': { auditScope: AuditScope; skillMarketplace: SkillMarketplace };
  'skill.marketplace.audit.updated:after': { auditScope: AuditScope; skillMarketplace: SkillMarketplace; previousSkillMarketplace: SkillMarketplace };
  'skill.marketplace.audit.archived:after': { auditScope: AuditScope; skillMarketplace: SkillMarketplace };

  'skill.destination.audit.sync_forced:after': { auditScope: AuditScope; skillDestination: SkillDestination; skillDestinationSync: SkillDestinationSync };
  'skill.destination.audit.storage_migrated:after': { auditScope: AuditScope; skillDestination: SkillDestination; requestedBy: 'cron' | 'ops' };
  'skill.destination.audit.storage_demoted:after': { auditScope: AuditScope; skillDestination: SkillDestination; previousCodeBucketId: string | null };

  'skill.group.audit.created:after': { auditScope: AuditScope; skillGroup: AuditSkillGroup };
  'skill.group.audit.updated:after': { auditScope: AuditScope; skillGroup: AuditSkillGroup; previousSkillGroup: AuditSkillGroup };
  'skill.group.audit.archived:after': { auditScope: AuditScope; skillGroup: AuditSkillGroup };
  'skill.group.audit.skill_added:after': { auditScope: AuditScope; skillGroupId: string; skillId: string };
  'skill.group.audit.skill_removed:after': { auditScope: AuditScope; skillGroupId: string; skillId: string };

  'skill.template.audit.created:after': { auditScope: AuditScope; skillTemplate: AuditSkillTemplate };
  'skill.template.audit.updated:after': { auditScope: AuditScope; skillTemplate: AuditSkillTemplate; previousSkillTemplate: AuditSkillTemplate };
  'skill.template.audit.archived:after': { auditScope: AuditScope; skillTemplate: AuditSkillTemplate };

  'skill.merge_request.audit.created:after': { auditScope: AuditScope; mergeRequest: AuditSkillMergeRequest };
  'skill.merge_request.audit.merged:after': { auditScope: AuditScope; mergeRequest: AuditSkillMergeRequest };
  'skill.merge_request.audit.closed:after': { auditScope: AuditScope; mergeRequest: AuditSkillMergeRequest };
  'skill.merge_request.audit.rolled_back:after': { auditScope: AuditScope; mergeRequest: AuditSkillMergeRequest };

  'skill.security_review.audit.dismissed:after': { auditScope: AuditScope; securityReview: AuditSkillSecurityReview };
  'skill.security_review.audit.restored:after': { auditScope: AuditScope; securityReview: AuditSkillSecurityReview };

  'skill.store.size:before': SkillStoreFabricOwner;

  'file.upload.created:before': FileFabricOwner;
  'file.upload.created:after': FileFabricOwner & { fileUpload: FileUpload };
  'file.upload.completed:before': FileFabricOwner & { fileUpload: FileUpload };
  'file.upload.completed:after': FileFabricOwner & { fileUpload: FileUpload; file: File };

  'file.created:before': FileFabricOwner & { isTemplateBacking?: boolean };
  'file.created:after': FileFabricOwner & { file: AuditFile };
  'file.deleted:after': FileFabricOwner & { file: AuditFile };

  'document.created:before': { instance: Instance; isTemplateBacking: boolean };
  'document.created:after': { instance: Instance; auditScope: AuditScope; document: AuditDocument };
  'document.deleted:after': { instance: Instance; auditScope: AuditScope; document: AuditDocument };
  'document.title_changed:after': { instance: Instance; documentId: string; previousTitle: string; title: string };
  'document.comment_thread.created:after': { instance: Instance; auditScope: AuditScope; document: AuditDocumentCommentEventDocument; thread: DocumentCommentThread; comment: DocumentComment };
  'document.comment_thread.updated:after': { instance: Instance; auditScope: AuditScope; document: AuditDocumentCommentEventDocument; thread: DocumentCommentThread; previousThread: DocumentCommentThread };
  'document.comment_thread.deleted:after': { instance: Instance; auditScope: AuditScope; document: AuditDocumentCommentEventDocument; thread: DocumentCommentThread };
  'document.comment.created:after': { instance: Instance; auditScope: AuditScope; document: AuditDocumentCommentEventDocument; thread: DocumentCommentThread; comment: DocumentComment };
  'document.comment.updated:after': { instance: Instance; auditScope: AuditScope; document: AuditDocumentCommentEventDocument; thread: DocumentCommentThread; comment: DocumentComment; previousComment: DocumentComment };
  'document.comment.deleted:after': { instance: Instance; auditScope: AuditScope; document: AuditDocumentCommentEventDocument; thread: DocumentCommentThread; comment: DocumentComment };
  'document.version.sealed:after': { document: { id: string; title: string }; version: { id: string; versionNumber: number; byteSize: number; editedAt: Date }; previousVersionId: string | null; editors: { auditScope: AuditScope }[] };

  'store.created:after': { auditScope: AuditScope; store: AuditStore };
  'store.updated:after': { auditScope: AuditScope; store: AuditStore; previousStore: AuditStore };
  'store.deleted:after': { auditScope: AuditScope; store: AuditStore };
  'store.items.modified:after': { auditScope: AuditScope; store: AuditStore; skill: { id: string } | null; operations: StoreItemFabricOperation[]; counts: { add: number; modify: number; remove: number }; truncated: boolean };

  'provider.deployment.created:before': ProviderEventBase;
  'provider.deployment.created:after': ProviderEventBase & { deployment: AuditSubspaceProviderDeployment };
  'provider.deployment.updated:before': ProviderEventBase;
  'provider.deployment.updated:after': ProviderEventBase & { deployment: AuditSubspaceProviderDeployment; previousDeployment: AuditSubspaceProviderDeployment };
  'provider.deployment.deleted:before': ProviderEventBase;
  'provider.deployment.deleted:after': ProviderEventBase & { deployment: AuditSubspaceProviderDeployment };

  'provider.config.created:before': ProviderEventBase;
  'provider.config.created:after': ProviderEventBase & { config: AuditSubspaceProviderConfig };
  'provider.config.updated:before': ProviderEventBase;
  'provider.config.updated:after': ProviderEventBase & { config: AuditSubspaceProviderConfig; previousConfig: AuditSubspaceProviderConfig };
  'provider.config.deleted:before': ProviderEventBase;
  'provider.config.deleted:after': ProviderEventBase & { config: AuditSubspaceProviderConfig };

  'provider.auth_config.created:before': ProviderEventBase;
  'provider.auth_config.created:after': ProviderEventBase & { authConfig: AuditSubspaceProviderAuthConfig };
  'provider.auth_config.updated:before': ProviderEventBase;
  'provider.auth_config.updated:after': ProviderEventBase & { authConfig: AuditSubspaceProviderAuthConfig; previousAuthConfig: AuditSubspaceProviderAuthConfig };
  'provider.auth_config.deleted:before': ProviderEventBase;
  'provider.auth_config.deleted:after': ProviderEventBase & { authConfig: AuditSubspaceProviderAuthConfig };
  'provider.auth_config.profile_updated:after': { authConfigId: string; integrationInstanceProviderIds: string[]; previousProfileUid: string | null; profileUid: string | null };

  'provider.auth_credentials.created:before': ProviderEventBase;
  'provider.auth_credentials.created:after': ProviderEventBase & { authCredentials: AuditSubspaceProviderAuthCredentials };
  'provider.auth_credentials.updated:before': ProviderEventBase;
  'provider.auth_credentials.updated:after': ProviderEventBase & { authCredentials: AuditSubspaceProviderAuthCredentials; previousAuthCredentials: AuditSubspaceProviderAuthCredentials };
  'provider.auth_credentials.managed_created:after': { auditScope: AuditScope; authCredentials: AuditSubspaceProviderAuthCredentials };
  'provider.auth_credentials.managed_updated:after': { auditScope: AuditScope; authCredentials: AuditSubspaceProviderAuthCredentials; previousAuthCredentials: AuditSubspaceProviderAuthCredentials };

  'provider.auth_credentials.deleted:before': ProviderEventBase;
  'provider.auth_credentials.deleted:after': ProviderEventBase & { authCredentials: AuditSubspaceProviderAuthCredentials };

  'provider.auth_export.created:before': ProviderEventBase;
  'provider.auth_export.created:after': ProviderEventBase & { authExport: AuditSubspaceProviderAuthExport };

  'provider.auth_import.created:before': ProviderEventBase;
  'provider.auth_import.created:after': ProviderEventBase & { authImport: AuditSubspaceProviderAuthImport };

  'provider.config_vault.created:before': ProviderEventBase;
  'provider.config_vault.created:after': ProviderEventBase & { configVault: AuditSubspaceProviderConfigVault };
  'provider.config_vault.updated:before': ProviderEventBase;
  'provider.config_vault.updated:after': ProviderEventBase & { configVault: AuditSubspaceProviderConfigVault; previousConfigVault: AuditSubspaceProviderConfigVault };
  'provider.config_vault.deleted:before': ProviderEventBase;
  'provider.config_vault.deleted:after': ProviderEventBase & { configVault: AuditSubspaceProviderConfigVault };

  'provider.integration.created:before': ProviderEventBase;
  'provider.integration.created:after': ProviderEventBase & { integration: AuditSubspaceIntegration };
  'provider.integration.updated:before': ProviderEventBase;
  'provider.integration.updated:after': ProviderEventBase & { integration: AuditSubspaceIntegration; previousIntegration: AuditSubspaceIntegration };
  'provider.integration.deleted:before': ProviderEventBase;
  'provider.integration.deleted:after': ProviderEventBase & { integration: AuditSubspaceIntegration };

  'provider.integration_instance.created:before': ProviderEventBase;
  'provider.integration_instance.created:after': ProviderEventBase & { integrationInstance: AuditSubspaceIntegrationInstance };
  'provider.integration_instance.updated:before': ProviderEventBase;
  'provider.integration_instance.updated:after': ProviderEventBase & { integrationInstance: AuditSubspaceIntegrationInstance; previousIntegrationInstance: AuditSubspaceIntegrationInstance };
  'provider.integration_instance.deleted:before': ProviderEventBase;
  'provider.integration_instance.deleted:after': ProviderEventBase & { integrationInstance: AuditSubspaceIntegrationInstance };

  'provider.integration_provider.created:before': ProviderEventBase;
  'provider.integration_provider.created:after': ProviderEventBase & { integrationProvider: AuditSubspaceIntegrationProvider };
  'provider.integration_provider.updated:before': ProviderEventBase;
  'provider.integration_provider.updated:after': ProviderEventBase & { integrationProvider: AuditSubspaceIntegrationProvider; previousIntegrationProvider: AuditSubspaceIntegrationProvider };
  'provider.integration_provider.deleted:before': ProviderEventBase;
  'provider.integration_provider.deleted:after': ProviderEventBase & { integrationProvider: AuditSubspaceIntegrationProvider };

  'provider.integration_instance_group.created:before': ProviderEventBase;
  'provider.integration_instance_group.created:after': ProviderEventBase & { integrationInstanceGroup: AuditSubspaceIntegrationInstanceGroup };
  'provider.integration_instance_group.updated:before': ProviderEventBase;
  'provider.integration_instance_group.updated:after': ProviderEventBase & { integrationInstanceGroup: AuditSubspaceIntegrationInstanceGroup; previousIntegrationInstanceGroup: AuditSubspaceIntegrationInstanceGroup };
  'provider.integration_instance_group.deleted:before': ProviderEventBase;
  'provider.integration_instance_group.deleted:after': ProviderEventBase & { integrationInstanceGroup: AuditSubspaceIntegrationInstanceGroup };

  'provider.integration_instance_provider.set:before': ProviderEventBase;
  'provider.integration_instance_provider.set:after': ProviderEventBase & { integrationInstanceProvider: AuditSubspaceIntegrationInstanceProvider };

  'provider.integration_instance_group_provider.set:before': ProviderEventBase;
  'provider.integration_instance_group_provider.set:after': ProviderEventBase & { integrationInstanceGroupProvider: AuditSubspaceIntegrationInstanceProvider };
  'provider.integration_instance_group_provider.deleted:before': ProviderEventBase;
  'provider.integration_instance_group_provider.deleted:after': ProviderEventBase & { integrationInstanceGroupProvider: AuditSubspaceIntegrationInstanceProvider };

  'identity.agent.created:before': ProviderEventBase;
  'identity.agent.created:after': ProviderEventBase & { agent: AuditSubspaceAgent };
  'identity.agent.updated:before': ProviderEventBase;
  'identity.agent.updated:after': ProviderEventBase & { agent: AuditSubspaceAgent; previousAgent: AuditSubspaceAgent };
  'identity.agent.deleted:before': ProviderEventBase;
  'identity.agent.deleted:after': ProviderEventBase & { agent: AuditSubspaceAgent };

  'identity.agent_client.created:before': ProviderEventBase;
  'identity.agent_client.created:after': ProviderEventBase & { agentClient: AuditSubspaceAgentClient };

  'identity.actor.created:before': ProviderEventBase;
  'identity.actor.created:after': ProviderEventBase & { identityActor: AuditSubspaceIdentityActor };
  'identity.actor.deleted:before': ProviderEventBase;
  'identity.actor.deleted:after': ProviderEventBase & { identityActor: AuditSubspaceIdentityActor };

  'identity.created:before': ProviderEventBase;
  'identity.created:after': ProviderEventBase & { identity: AuditSubspaceIdentity };
  'identity.deleted:before': ProviderEventBase;
  'identity.deleted:after': ProviderEventBase & { identity: AuditSubspaceIdentity };
  'identity.updated:before': ProviderEventBase;
  'identity.updated:after': ProviderEventBase & { identity: AuditSubspaceIdentity; previousIdentity: AuditSubspaceIdentity };

  'identity.credential.created:before': ProviderEventBase;
  'identity.credential.created:after': ProviderEventBase & { identityCredential: AuditSubspaceIdentityCredential };
  'identity.credential.updated:before': ProviderEventBase;
  'identity.credential.updated:after': ProviderEventBase & { identityCredential: AuditSubspaceIdentityCredential; previousIdentityCredential: AuditSubspaceIdentityCredential };
  'identity.credential.deleted:before': ProviderEventBase;
  'identity.credential.deleted:after': ProviderEventBase & { identityCredential: AuditSubspaceIdentityCredential };

  'identity.delegation.created:before': ProviderEventBase;
  'identity.delegation.created:after': ProviderEventBase & { identityDelegation: AuditSubspaceIdentityDelegation };
  'identity.delegation.revoked:before': ProviderEventBase;
  'identity.delegation.revoked:after': ProviderEventBase & { identityDelegation: AuditSubspaceIdentityDelegation };

  'identity.delegation_config.created:before': ProviderEventBase;
  'identity.delegation_config.created:after': ProviderEventBase & { identityDelegationConfig: AuditSubspaceIdentityDelegationConfig };
  'identity.delegation_config.updated:before': ProviderEventBase;
  'identity.delegation_config.updated:after': ProviderEventBase & { identityDelegationConfig: AuditSubspaceIdentityDelegationConfig; previousIdentityDelegationConfig: AuditSubspaceIdentityDelegationConfig };
  'identity.delegation_config.deleted:before': ProviderEventBase;
  'identity.delegation_config.deleted:after': ProviderEventBase & { identityDelegationConfig: AuditSubspaceIdentityDelegationConfig };

  'provider.integration_setup_session.created:before': ProviderEventBase;
  'provider.integration_setup_session.created:after': ProviderEventBase & { setupSession: AuditSubspaceIntegrationSetupSession };

  'provider.setup_session.created:before': ProviderEventBase;
  'provider.setup_session.created:after': ProviderEventBase & { setupSession: AuditSubspaceProviderSetupSession };
  'provider.setup_session.updated:before': ProviderEventBase;
  'provider.setup_session.updated:after': ProviderEventBase & { setupSession: AuditSubspaceProviderSetupSession; previousSetupSession: AuditSubspaceProviderSetupSession };
  'provider.setup_session.deleted:before': ProviderEventBase;
  'provider.setup_session.deleted:after': ProviderEventBase & { setupSession: AuditSubspaceProviderSetupSession };

  'provider.setup_session.email.created:before': ProviderEventBase & { setupSession: AuditSubspaceProviderSetupSession; recipient: { email: string; organizationMemberId: string | null } };
  'provider.setup_session.email.created:after': ProviderEventBase & { setupSession: AuditSubspaceProviderSetupSession; setupSessionEmail: AuditSubspaceProviderSetupSessionEmail };

  'provider.public_mcp_server.created:before': ProviderEventBase;
  'provider.public_mcp_server.created:after': ProviderEventBase & { publicMcpServer: AuditSubspacePublicMcpServer };
  'provider.public_mcp_server.updated:before': ProviderEventBase;
  'provider.public_mcp_server.updated:after': ProviderEventBase & { publicMcpServer: AuditSubspacePublicMcpServer; previousPublicMcpServer: AuditSubspacePublicMcpServer };
  'provider.public_mcp_server.archived:before': ProviderEventBase;
  'provider.public_mcp_server.archived:after': ProviderEventBase & { publicMcpServer: AuditSubspacePublicMcpServer };
  'provider.public_mcp_grant.created:before': ProviderEventBase & { publicMcpServer: AuditSubspacePublicMcpServer };
  'provider.public_mcp_grant.created:after': ProviderEventBase & { grant: AuditSubspacePublicMcpServerGrant };
  'provider.public_mcp_grant.revoked:before': ProviderEventBase;
  'provider.public_mcp_grant.revoked:after': ProviderEventBase & { grant: AuditSubspacePublicMcpServerGrant };
  'provider.public_mcp_grant.used:after': { tenantId: string; instanceOid: bigint; publicMcpServerOid: bigint; grantId: string; hourBucket: Date };

  'provider.callback.updated:before': ProviderEventBase;
  'provider.callback.updated:after': ProviderEventBase & { callback: AuditSubspaceCallback; previousCallback: AuditSubspaceCallback; changedTriggerGroupKeys?: string[] };
  'provider.webhook_registration.created:before': ProviderEventBase;
  'provider.webhook_registration.created:after': ProviderEventBase & { webhookRegistration: AuditSubspaceWebhookRegistration };
  'provider.webhook_registration.setup_completed:before': ProviderEventBase;
  'provider.webhook_registration.setup_completed:after': ProviderEventBase & { webhookRegistration: AuditSubspaceWebhookRegistration };
  'provider.webhook_registration.updated:before': ProviderEventBase;
  'provider.webhook_registration.updated:after': ProviderEventBase & { webhookRegistration: AuditSubspaceWebhookRegistration; previousWebhookRegistration: AuditSubspaceWebhookRegistration };
  'provider.webhook_registration.archived:before': ProviderEventBase;
  'provider.webhook_registration.archived:after': ProviderEventBase & { webhookRegistration: AuditSubspaceWebhookRegistration };

  'provider.session.created:before': ProviderEventBase;
  'provider.session.created:after': ProviderEventBase & { session: AuditSubspaceSession };
  'provider.session.updated:before': ProviderEventBase;
  'provider.session.updated:after': ProviderEventBase & { session: AuditSubspaceSession; previousSession: AuditSubspaceSession };
  /**
   * A session created or rotated for an ephemeral managed session. The managed session
   * itself is not audited -- it is the mechanism -- but the sessions it stands up are
   * real sessions and belong in the log, attributed to the system actor that made them.
   */
  'provider.session.ephemeral_created:before': { instanceOid: bigint };
  'provider.session.ephemeral_created:after': { instanceOid: bigint; auditScope: AuditScope; session: AuditSubspaceSession };

  'provider.session.deleted:before': ProviderEventBase;
  'provider.session.deleted:after': ProviderEventBase & { session: AuditSubspaceSession };

  'provider.session.provider.created:before': ProviderEventBase;
  'provider.session.provider.created:after': ProviderEventBase & { sessionProvider: AuditSubspaceSessionProvider };
  'provider.session.provider.updated:before': ProviderEventBase;
  'provider.session.provider.updated:after': ProviderEventBase & { sessionProvider: AuditSubspaceSessionProvider; previousSessionProvider: AuditSubspaceSessionProvider };
  'provider.session.provider.deleted:before': ProviderEventBase;
  'provider.session.provider.deleted:after': ProviderEventBase & { sessionProvider: AuditSubspaceSessionProvider };

  'provider.session_template.created:before': ProviderEventBase;
  'provider.session_template.created:after': ProviderEventBase & { sessionTemplate: AuditSubspaceSessionTemplate };
  'provider.session_template.updated:before': ProviderEventBase;
  'provider.session_template.updated:after': ProviderEventBase & { sessionTemplate: AuditSubspaceSessionTemplate; previousSessionTemplate: AuditSubspaceSessionTemplate };
  'provider.session_template.deleted:before': ProviderEventBase;
  'provider.session_template.deleted:after': ProviderEventBase & { sessionTemplate: AuditSubspaceSessionTemplate };

  'provider.session_template.provider.created:before': ProviderEventBase;
  'provider.session_template.provider.created:after': ProviderEventBase & { sessionTemplateProvider: AuditSubspaceSessionTemplateProvider };
  'provider.session_template.provider.updated:before': ProviderEventBase;
  'provider.session_template.provider.updated:after': ProviderEventBase & { sessionTemplateProvider: AuditSubspaceSessionTemplateProvider; previousSessionTemplateProvider: AuditSubspaceSessionTemplateProvider };
  'provider.session_template.provider.deleted:before': ProviderEventBase;
  'provider.session_template.provider.deleted:after': ProviderEventBase & { sessionTemplateProvider: AuditSubspaceSessionTemplateProvider };

  'provider.session_message.created:before': ProviderEventBase;
  'provider.session_message.usage:after': {
    instanceOid: bigint;
    clientMessageIncrement: number;
    providerMessageIncrement: number;
    toolOid: bigint | null;
    methodOrToolKey: string | null;
  };
  'provider.tool_call.created:before': ProviderEventBase;
  'provider.tool_call.created:after': ProviderEventBase & { toolCall: SubspaceToolCall };

  'protoguard.scan.completed:after': { organizationId: string; scanKey: string };

  'protoguard.filter_setting.updated:before': ProviderEventBase & { filterId: string };
  'protoguard.filter_setting.updated:after': ProviderEventBase & {
    setting: AuditSubspaceProtoGuardFilterSetting;
    previousSetting: AuditSubspaceProtoGuardFilterSetting;
  };

  'protoguard.alert_threshold.updated:before': ProviderEventBase;
  'protoguard.alert_threshold.updated:after': ProviderEventBase & {
    threshold: AuditSubspaceProtoGuardAlertThreshold;
    previousThreshold: AuditSubspaceProtoGuardAlertThreshold;
  };

  'protoguard.tenant_setting.updated:before': ProviderEventBase;
  'protoguard.tenant_setting.updated:after': ProviderEventBase & {
    setting: AuditSubspaceProtoGuardTenantSetting;
    previousSetting: AuditSubspaceProtoGuardTenantSetting;
  };

  'protoguard.suppression.created:before': ProviderEventBase & { filterId: string };
  'protoguard.suppression.created:after': ProviderEventBase & {
    suppression: AuditSubspaceProtoGuardSuppression;
  };

  'protoguard.suppression.archived:before': ProviderEventBase & { suppressionId: string };
  'protoguard.suppression.archived:after': ProviderEventBase & {
    suppression: AuditSubspaceProtoGuardSuppression;
  };

  'protoguard.alert.created:after': { auditScope: AuditScope; alert: AuditSubspaceProtoGuardAlert };

  'security_review.run.started:before': ProviderEventBase & { run: SecurityReviewRunEvent };
  'security_review.run.completed:after': ProviderEventBase & { run: SecurityReviewRunEvent; costMicros: number };

  'provider.custom_provider.created:before': ProviderEventBase;
  'provider.custom_provider.created:after': ProviderEventBase & { customProvider: AuditSubspaceCustomProvider };
  'provider.custom_provider.updated:before': ProviderEventBase;
  'provider.custom_provider.updated:after': ProviderEventBase & { customProvider: AuditSubspaceCustomProvider; previousCustomProvider: AuditSubspaceCustomProvider };
  'provider.custom_provider.archived:before': ProviderEventBase;
  'provider.custom_provider.archived:after': ProviderEventBase & { customProvider: AuditSubspaceCustomProvider };

  'provider.custom_provider.version.created:before': ProviderEventBase;
  'provider.custom_provider.version.created:after': ProviderEventBase & { customProviderVersion: AuditSubspaceCustomProviderVersion };

  'provider.custom_provider.commit.created:before': ProviderEventBase;
  'provider.custom_provider.commit.created:after': ProviderEventBase & { customProviderCommit: AuditSubspaceCustomProviderCommit };

  'provider.scm_repository.created:before': ProviderEventBase;
  'provider.scm_repository.created:after': ProviderEventBase & { scmRepository: AuditSubspaceScmRepo };
  'provider.scm_repository.linked:before': ProviderEventBase;
  'provider.scm_repository.linked:after': ProviderEventBase & { scmRepository: AuditSubspaceScmRepo; customProvider?: { id: string; name: string } | null };

  'provider.custom_provider.code_bucket.file.written:before': ProviderEventBase;
  'provider.custom_provider.code_bucket.file.written:after': ProviderEventBase & { file: AuditSubspaceCodeBucketFile };
  'provider.custom_provider.code_bucket.file.deleted:before': ProviderEventBase;
  'provider.custom_provider.code_bucket.file.deleted:after': ProviderEventBase & { file: AuditSubspaceCodeBucketFile };

  'provider.provider_listing_group.created:before': ProviderEventBase;
  'provider.provider_listing_group.created:after': ProviderEventBase & { providerGroup: SubspaceProviderListingGroup };
  'provider.provider_listing_group.updated:before': ProviderEventBase;
  'provider.provider_listing_group.updated:after': ProviderEventBase & { providerGroup: SubspaceProviderListingGroup; previousProviderGroup: SubspaceProviderListingGroup };
  'provider.provider_listing_group.listing.added:before': ProviderEventBase;
  'provider.provider_listing_group.listing.added:after': ProviderEventBase & { providerGroup: SubspaceProviderListingGroup; providerListing: { id: string; provider: { id: string; name: string } } };
  'provider.provider_listing_group.listing.removed:before': ProviderEventBase;
  'provider.provider_listing_group.listing.removed:after': ProviderEventBase & { providerGroup: SubspaceProviderListingGroup; providerListing: { id: string; provider: { id: string; name: string } } };
  'provider.provider_listing_group.deleted:before': ProviderEventBase;
  'provider.provider_listing_group.deleted:after': ProviderEventBase & { providerGroup: SubspaceProviderListingGroup };

  'instance.network.firewall.created:before': ProviderEventBase;
  'instance.network.firewall.created:after': ProviderEventBase & { firewall: AuditSubspaceFirewall };
  'instance.network.firewall.updated:before': ProviderEventBase;
  'instance.network.firewall.updated:after': ProviderEventBase & { firewall: AuditSubspaceFirewall; previousFirewall: AuditSubspaceFirewall };
  'instance.network.firewall.deleted:before': ProviderEventBase;
  'instance.network.firewall.deleted:after': ProviderEventBase & { firewall: AuditSubspaceFirewall };
  'instance.network.firewall.network_policy.attached:before': ProviderEventBase;
  'instance.network.firewall.network_policy.attached:after': ProviderEventBase & { firewall: AuditSubspaceFirewall; previousFirewall: AuditSubspaceFirewall };
  'instance.network.firewall.network_policy.detached:before': ProviderEventBase;
  'instance.network.firewall.network_policy.detached:after': ProviderEventBase & { firewall: AuditSubspaceFirewall; previousFirewall: AuditSubspaceFirewall };

  'instance.network.integration_firewall_assignment.created:before': ProviderEventBase;
  'instance.network.integration_firewall_assignment.created:after': ProviderEventBase & { firewallAssignment: AuditSubspaceIntegrationFirewallAssignment };
  'instance.network.integration_firewall_assignment.deleted:before': ProviderEventBase;
  'instance.network.integration_firewall_assignment.deleted:after': ProviderEventBase & { firewallAssignment: AuditSubspaceIntegrationFirewallAssignment };

  'instance.network.network_policy.created:before': ProviderEventBase;
  'instance.network.network_policy.created:after': ProviderEventBase & { networkPolicy: AuditSubspaceNetworkPolicy };
  'instance.network.network_policy.updated:before': ProviderEventBase;
  'instance.network.network_policy.updated:after': ProviderEventBase & { networkPolicy: AuditSubspaceNetworkPolicy; previousNetworkPolicy: AuditSubspaceNetworkPolicy };
  'instance.network.network_policy.deleted:before': ProviderEventBase;
  'instance.network.network_policy.deleted:after': ProviderEventBase & { networkPolicy: AuditSubspaceNetworkPolicy };
  'instance.network.network_policy.rule.created:before': ProviderEventBase;
  'instance.network.network_policy.rule.created:after': ProviderEventBase & { networkPolicy: AuditSubspaceNetworkPolicy; previousNetworkPolicy: AuditSubspaceNetworkPolicy; rule: PrismaJson.NetworkPolicyRule };
  'instance.network.network_policy.rule.updated:before': ProviderEventBase;
  'instance.network.network_policy.rule.updated:after': ProviderEventBase & { networkPolicy: AuditSubspaceNetworkPolicy; previousNetworkPolicy: AuditSubspaceNetworkPolicy; rule: PrismaJson.NetworkPolicyRule };
  'instance.network.network_policy.rule.deleted:before': ProviderEventBase;
  'instance.network.network_policy.rule.deleted:after': ProviderEventBase & { networkPolicy: AuditSubspaceNetworkPolicy; previousNetworkPolicy: AuditSubspaceNetworkPolicy; ruleId: string };

  'networking.firewall.changed:after': { firewallId: string };
  'networking.firewall.mirrored:after': { firewallId: string };
  'networking.network_policy.changed:after': { networkPolicyId: string };
  'networking.network_policy.mirrored:after': { networkPolicyId: string };
}
