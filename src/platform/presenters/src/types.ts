import type {
  Chat,
  ChatAuthor,
  ChatChannel,
  ChatConnection,
  ChatConnectionProvider,
  ChatEvent,
  ChatInstance,
  ChatInstanceProvider,
  ChatMessage,
  ChatMessageAttachment,
  ChatThread,
  ChatWorkspace,
  Provider as ChatProvider,
  SessionWarning,
  Prisma as SubspacePrisma
} from '@metorial-subspace/db';
import type { SessionMessageBodies } from '@metorial-subspace/connection-utils';
import type { ReactionCount } from '@slates/adapter-chat';
import type { GenesisInternalClient } from '@metorial/genesis-client';
import type {
  sandboxDiskResizeService,
  sandboxDiskService,
  sandboxImageBuildService,
  sandboxImageService,
  sandboxImageVersionService,
  sandboxMachineAccessService,
  sandboxMachineErrorService,
  sandboxMachineEventService,
  sandboxMachineInstanceService,
  sandboxMachineOperationService,
  sandboxMachineService,
  sandboxMachineUsageService,
  SandboxMachineWithTenant,
  sandboxSpecService
} from '@metorial/module-sandbox';
import type {
  CallbackEventDetails,
  CallbackEventWithRelations,
  CallbackInstanceWithRelations,
  CallbackWithRelations,
  TriggerSelectionOption,
  WebhookEvent,
  WebhookRegistrationWithRelations
} from '@metorial-subspace/module-callback';
import type { providerSetupSessionEmailInclude } from '@metorial-subspace/module-auth';
import type { publisherService } from '@metorial-subspace/module-catalog';
import type {
  customProviderDeploymentService,
  scmConnectionService,
  scmConnectionSetupSessionService,
  scmProviderService,
  scmProviderSetupSessionService,
  scmRepositoryService
} from '@metorial-subspace/module-custom-provider';
import type { IntegrationInternetGatewayNetworkLogsResponse } from '@metorial-subspace/module-enclave';
import type {
  integrationInclude,
  integrationInstanceGroupInclude,
  integrationInstanceGroupProviderInclude,
  integrationInstanceInclude,
  integrationInstanceProviderPresentableInclude,
  integrationInstanceProviderVersionInclude,
  integrationProviderInclude,
  integrationProviderVersionInclude,
  integrationSetupSessionInclude,
  magicMcpServerProviderInclude
} from '@metorial-subspace/module-integration';
import type {
  providerInvocationService,
  providerRunLogsService
} from '@metorial-subspace/module-session';
import type {
  ProviderVariantEnrichment,
  ProviderVersionEnrichment
} from '@metorial-subspace/provider-utils';
import {
  AccessPolicy,
  AccessPolicyAssignment,
  AccessPolicyInstance,
  AccessPolicyProject,
  AccessPolicyRole,
  AccessPolicyVersion,
  AccessRole,
  AccessRoleVersion,
  AccessTag,
  AccessTagEntity,
  AccessTagPolicy,
  AgentTrackingIngestSource,
  AgentTrackingIngestToken,
  ApiKey,
  ApiKeySecret,
  ApiKeyType,
  AuditLogStream,
  AuditLogStreamEvent,
  CliDevice,
  Consumer,
  ConsumerAccess,
  ConsumerAccessListing,
  ConsumerAccessRequest,
  ConsumerAuthAttempt,
  ConsumerAuthClient,
  ConsumerAuthClientSurface,
  ConsumerAuthTestAuthorization,
  AiToolPolicyStatus,
  ConsumerDevice,
  ConsumerDeviceClient,
  ConsumerDeviceConnectionMode,
  ConsumerDeviceDetection,
  ConsumerDeviceSettings,
  ConsumerGroup,
  ConsumerIntegration,
  ConsumerIntegrationEndpoint,
  ConsumerIntegrationSession,
  ConsumerInvite,
  ConsumerConnectionAccount,
  ConsumerProfile,
  ConsumerProfileGroup,
  ConsumerSession,
  ConsumerSurface,
  ConsumerSurfaceProviderGroup,
  ConsumerToken,
  Document,
  DocumentComment,
  DocumentCommentThread,
  DocumentParticipant,
  EventDeliveryAttempt,
  EventDeliveryIntent,
  EventDestination,
  EventDestinationListener,
  File,
  FileLink,
  Instance,
  InstanceConsumer,
  MachineAccess,
  MagicMcpEndpoint,
  MagicMcpEndpointMember,
  MagicMcpEndpointServer,
  MagicMcpGroup,
  MagicMcpGroupToken,
  MagicMcpServer,
  MagicMcpServerAlias,
  MagicMcpSession,
  MagicMcpToken,
  McpClientType,
  Namespace,
  NamespaceCompartment,
  NamespaceProperty,
  OAuthApplication,
  OAuthApplicationClientSecret,
  OAuthAuthorization,
  OAuthInstallation,
  Organization,
  OrganizationActor,
  OrganizationConfig,
  OrganizationConfigType,
  OrganizationInvite,
  OrganizationLayout,
  OrganizationLayoutType,
  OrganizationMember,
  Outpost,
  OutpostAccess,
  OutpostCredential,
  Portal,
  Prisma,
  Profile,
  Project,
  ProviderTemplate,
  ProviderTemplateServiceAccount,
  Sandbox,
  Secret,
  SecretType,
  ServiceAccount,
  ServiceAccountCredential,
  Skill,
  SkillConfiguration,
  SkillExport,
  SkillForkSync,
  SkillGroup,
  SkillMarketplace,
  SkillMarketplacePlugin,
  SkillMarketplaceRepository,
  SkillMergeRequest,
  SkillMergeRequestComment,
  SkillMergeRequestEvent,
  SkillMergeRequestItem,
  SkillPlugin,
  SkillPluginRepository,
  SkillPluginSkill,
  SkillTemplate,
  Store,
  StoreParticipant,
  StoreParticipantActor,
  StoreParticipantPermissions,
  SandboxRegion,
  SystemEvent,
  Team,
  TeamMember,
  TeamProject,
  User,
  UserStatus,
  UserType,
  WebhookDestination
} from '@metorial/db';
import type {
  AgentTrackingInstanceSettingsValues,
  AgentTrackingOrganizationSettingsValues,
  AgentTrackingProjectSettingsValues
} from '@metorial/fabric';
import type { AnyAccessTagSelector } from '@metorial/module-access';
import type {
  AgentTrackingCoverage,
  AgentTrackingFilterValues,
  AgentTrackingMcpServerUsage,
  AgentTrackingProviderCalls,
  AgentTrackingMemberInsights,
  AgentTrackingSeenMember,
  AgentTrackingSessionDetail,
  AgentTrackingSessionToolCalls,
  AgentTrackingSessionView,
  AgentTrackingSetupStatus,
  AgentTrackingSkillUsage,
  AgentTrackingSpendBreakdown,
  AgentTrackingSpendReport,
  AgentTrackingSpendTimeline,
  AgentTrackingToolCallSession,
  AgentTrackingViewRecord
} from '@metorial/module-agent-tracking-query';
import type {
  AgentTrackingPrivacy,
  AgentTrackingSettingsServiceStatus,
  serviceRetentionDefaults
} from '@metorial/module-agent-tracking-sync';
import type {
  AiGatewayAlertMember,
  AiGatewayAlertRecipient,
  AiGatewayCatalogProvider,
  aiGatewayCatalogService,
  aiGatewayConfigService,
  AiGatewayConsumer,
  AiGatewayExportWithFile,
  AiGatewayGuardrailTest,
  AiGatewayInferenceLog,
  AiGatewayLab,
  AiGatewayLimit,
  AiGatewayLimitAlert,
  AiGatewayLimitAlertStatus,
  AiGatewayLimitAlertTrigger,
  AiGatewayLogDrain,
  AiGatewayModel,
  AiGatewayModelAccessEvaluation,
  AiGatewayModelAccessPolicy,
  AiGatewayModelAccessRule,
  AiGatewayModelAccessRuleBatch,
  AiGatewayEffectiveRules,
  AiGatewayRuleset,
  AiGatewayRulesetAssignment,
  AiGatewayModelAccessTarget,
  AiGatewayModelOffering,
  aiGatewayPlaygroundService,
  AiGatewayProviderConnection,
  aiGatewayRoutingService,
  AiGatewayToken,
  AiGatewayTokenPreview,
  aiGatewayUsageService,
  AiGatewayVirtualModel,
  aiGatewayVirtualModelService,
  AiGatewayVirtualModelTemplate,
  AiGatewayVirtualModelVersion
} from '@metorial/module-ai-gateway';
import type {
  TelemetryExportDestination,
  TelemetryExportEvent,
  TelemetryExportSource
} from '@metorial/module-telemetry-export';
import type { DetectionCatalog } from '@metorial/model-catalog/detection';
import type { AuditLog } from '@metorial/module-audit-log';
import {
  EnrichedConsumerSurface,
  type AiToolSummary,
  type DeviceMonitor
} from '@metorial/module-consumer-core';
import {
  ConsumerActivityAgent,
  ConsumerActivitySessionConnection,
  ConsumerProviderCatalogEntry,
  SkillMcpAvailability
} from '@metorial/module-consumer-entities';
import { Flags } from '@metorial/module-flags';
import type {
  OAuthAuthorizationLogWithRelations,
  OAuthAuthorizationRequestWithRelations
} from '@metorial/module-machine-access';
import type { EnrichedProviderTemplate } from '@metorial/module-magic';
import type { PolicyDocument, ProjectBrandOverride } from '@metorial/module-organization';
import type {
  AvailableProductAssistant,
  ProductAssistantConversationItemWithMessage,
  ProductAssistantConversationWithAssistant
} from '@metorial/module-product-assistant';
import {
  resourceActorPresentationInclude,
  type ResourceActorPresentationRecord
} from '@metorial/module-resource-actor';
import type {
  SkillFile,
  SkillFileChangeResult,
  SkillFileContent,
  SkillGroupItemResource,
  SkillGroupResource,
  SkillContentPreview,
  SkillItemResource,
  SkillResource,
  SkillTemplateItemResource,
  SkillTemplateResource
} from '@metorial/module-skill';
import type { SkillSyncRepositoryCheck } from '@metorial/module-skill-marketplace';
import { PresentableType } from '@metorial/presenter';

type RawProvider = SubspacePrisma.ProviderGetPayload<{
  include: {
    entry: true;
    publisher: true;
    ownerTenant: true;
    defaultVariant: {
      include: {
        backend: true;
        publisher: true;
        slate: true;
        currentVersion: {
          include: {
            specification: {
              omit: {
                value: true;
              };
            };
          };
        };
        provider: true;
      };
    };
    type: true;
  };
}>;

type RawProviderListing = SubspacePrisma.ProviderListingGetPayload<{
  omit: {
    readme: true;
  };
  include: {
    categories: true;
    collections: true;
    groups: true;
    publisher: true;
    provider: {
      include: {
        entry: true;
        publisher: true;
        ownerTenant: true;
        defaultVariant: {
          include: {
            backend: true;
            publisher: true;
            slate: true;
            currentVersion: {
              include: {
                specification: {
                  omit: {
                    value: true;
                  };
                };
              };
            };
            provider: true;
          };
        };
        type: true;
      };
    };
  };
}>;

type OwnerActorSelect = {
  select: {
    id: true;
    type: true;
    name: true;
    instanceConsumer: { select: { consumer: { select: { id: true } } } };
  };
};

type MagicMcpServerOwnerActor = Prisma.IdentityActorGetPayload<{
  select: {
    id: true;
    type: true;
    name: true;
    consumerActor: { select: { consumer: { select: { id: true } } } };
  };
}> | null;

type IdentityActorPresentInclude = {
  agent: true;
  defaultIdentity: { select: { id: true } };
  instanceConsumer: { select: { consumer: { select: { id: true } } } };
};

type RawIdentityActor = SubspacePrisma.IdentityActorGetPayload<{
  include: IdentityActorPresentInclude;
}> & {
  consumer?: Prisma.InstanceConsumerGetPayload<{
    include: {
      consumer: {
        include: {
          organizationMember: true;
          profiles: {
            include: {
              surface: true;
            };
          };
        };
      };
    };
  }>;
  consumerProfile?: {
    id: string;
    surface: { portal: { id: string } | null };
  };
};

type RawIdentityCredential = SubspacePrisma.IdentityCredentialGetPayload<{
  include: {
    identity: true;
    provider: true;
    deployment: true;
    config: true;
    authConfig: true;
    delegationConfig: true;
    integrationInstance: true;
    integrationInstanceProvider: true;
  };
}>;

type RawIdentity = SubspacePrisma.IdentityGetPayload<{
  include: {
    ownedByIntegrationInstance: {
      select: {
        id: true;
      };
    };
    actor: {
      include: IdentityActorPresentInclude;
    };
    delegationConfig: true;
    credentials: {
      include: {
        identity: true;
        provider: true;
        deployment: true;
        config: true;
        authConfig: true;
        delegationConfig: true;
        integrationInstance: true;
        integrationInstanceProvider: true;
      };
    };
  };
}>;

type RawIdentityDelegation = SubspacePrisma.IdentityDelegationGetPayload<{
  include: {
    identity: true;
    delegationConfig: true;
    attestation: true;
    request: {
      include: {
        requester: {
          include: IdentityActorPresentInclude;
        };
        identity: true;
      };
    };
    parties: {
      include: {
        actor: {
          include: IdentityActorPresentInclude;
        };
      };
    };
    credentials: {
      include: {
        credential: true;
      };
    };
  };
}>;

type RawIdentityDelegationConfig = SubspacePrisma.IdentityDelegationConfigGetPayload<{
  include: {
    currentVersion: true;
  };
}>;

type RawIdentityDelegationRequest = SubspacePrisma.IdentityDelegationRequestGetPayload<{
  include: {
    delegation: {
      include: {
        identity: true;
        delegationConfig: true;
        attestation: true;
        request: {
          include: {
            requester: {
              include: IdentityActorPresentInclude;
            };
            identity: true;
          };
        };
        parties: {
          include: {
            actor: {
              include: IdentityActorPresentInclude;
            };
          };
        };
        credentials: {
          include: {
            credential: true;
          };
        };
      };
    };
    requester: {
      include: IdentityActorPresentInclude;
    };
    identity: true;
  };
}>;

type RawProviderVersion = SubspacePrisma.ProviderVersionGetPayload<{
  include: {
    provider: true;
    specification: {
      omit: {
        value: true;
      };
    };
  };
}>;

type RawProviderDeployment = SubspacePrisma.ProviderDeploymentGetPayload<{
  include: {
    provider: true;
    defaultConfig: true;
    providerVariant: true;
    enclave: {
      select: {
        id: true;
      };
    };
    currentVersion: {
      include: {
        lockedVersion: {
          include: {
            specification: true;
          };
        };
      };
    };
  };
}>;

type RawProviderDeploymentPreview = SubspacePrisma.ProviderDeploymentGetPayload<{
  include: {
    provider: true;
  };
}>;

type RawProviderConfigPreview = SubspacePrisma.ProviderConfigGetPayload<{
  include: {
    provider: true;
  };
}>;

type RawProviderConfigVault = SubspacePrisma.ProviderConfigVaultGetPayload<{
  include: {
    provider: true;
    deployment: true;
  };
}>;

type RawProviderConfig = SubspacePrisma.ProviderConfigGetPayload<{
  include: {
    ownerActor: OwnerActorSelect;
    provider: true;
    deployment: true;
    specification: {
      omit: {
        value: true;
      };
    };
    fromVault: {
      include: {
        deployment: true;
      };
    };
  };
}>;

type RawProviderConfigSchema = SubspacePrisma.ProviderSpecificationGetPayload<{
  include: {
    provider: true;
  };
}>;

type RawProviderTool = SubspacePrisma.ProviderToolGetPayload<{
  include: {
    provider: true;
    specification: {
      omit: {
        value: true;
      };
    };
  };
}>;

export type RawProviderTrigger = SubspacePrisma.ProviderTriggerGetPayload<{
  include: {
    provider: true;
    specification: {
      omit: {
        value: true;
      };
    };
  };
}>;

export type RawProviderAuthMethod = SubspacePrisma.ProviderAuthMethodGetPayload<{
  include: {
    provider: true;
    specification: {
      omit: {
        value: true;
      };
    };
  };
}>;

type RawProviderSpecification = SubspacePrisma.ProviderSpecificationGetPayload<{
  include: {
    provider: true;
    providerTools: true;
    providerAuthMethods: true;
    providerTriggers: true;
  };
}>;

type RawProviderSpecificationChangeNotification =
  SubspacePrisma.ProviderSpecificationChangeNotificationGetPayload<{
    include: {
      version: {
        include: {
          provider: true;
        };
      };
      deploymentConfigPair: true;
      versionSpecificationChange: {
        include: {
          fromSpecification: true;
          toSpecification: true;
          fromVersion: true;
          toVersion: true;
        };
      };
      pairSpecificationChange: {
        include: {
          fromSpecification: true;
          toSpecification: true;
          fromPairVersion: {
            include: {
              version: true;
            };
          };
          toPairVersion: {
            include: {
              version: true;
            };
          };
        };
      };
    };
  }>;

export type RawCustomProvider = SubspacePrisma.CustomProviderGetPayload<{
  include: {
    provider: {
      include: {
        entry: true;
        publisher: true;
        ownerTenant: true;
        type: true;
        defaultVariant: {
          include: {
            provider: true;
            currentVersion: {
              include: {
                specification: {
                  omit: {
                    value: true;
                  };
                };
              };
            };
          };
        };
      };
    };
    scmRepo: true;
    draftCodeBucket: {
      include: {
        scmRepo: true;
      };
    };
  };
}> &
  Partial<ProviderVariantEnrichment>;

export type RawCustomProviderDeployment = SubspacePrisma.CustomProviderDeploymentGetPayload<{
  include: {
    customProvider: {
      include: {
        provider: true;
      };
    };
    creatorActor: true;
    customProviderVersion: true;
    commit: true;
    scmRepoPush: {
      include: {
        repo: true;
      };
    };
    immutableCodeBucket: {
      include: {
        scmRepo: true;
      };
    };
  };
}>;

export type RawCustomProviderEnvironment = SubspacePrisma.CustomProviderEnvironmentGetPayload<{
  include: {
    customProvider: {
      include: {
        provider: true;
      };
    };
    environment: true;
    providerEnvironment: {
      include: {
        currentVersion: true;
      };
    };
  };
}>;

export type RawCustomProviderVersion = SubspacePrisma.CustomProviderVersionGetPayload<{
  include: {
    customProvider: {
      include: {
        provider: true;
      };
    };
    deployment: {
      include: {
        commit: true;
        scmRepoPush: {
          include: {
            repo: true;
          };
        };
      };
    };
    providerVersion: true;
    immutableCodeBucket: {
      include: {
        scmRepo: true;
      };
    };
    customProviderEnvironmentVersions: {
      include: {
        customProviderEnvironment: {
          include: {
            environment: true;
            providerEnvironment: {
              include: {
                currentVersion: true;
              };
            };
          };
        };
      };
    };
    creatorActor: true;
  };
}> &
  Partial<ProviderVersionEnrichment>;

export type RawCustomProviderCommit = SubspacePrisma.CustomProviderCommitGetPayload<{
  include: {
    customProvider: {
      include: {
        provider: true;
      };
    };
    toEnvironment: {
      include: {
        environment: true;
        providerEnvironment: {
          include: {
            currentVersion: true;
          };
        };
      };
    };
    fromEnvironment: {
      include: {
        environment: true;
        providerEnvironment: {
          include: {
            currentVersion: true;
          };
        };
      };
    };
    targetCustomProviderVersion: {
      include: {
        deployment: {
          include: {
            commit: true;
            scmRepoPush: {
              include: {
                repo: true;
              };
            };
          };
        };
        providerVersion: true;
        immutableCodeBucket: {
          include: {
            scmRepo: true;
          };
        };
        customProviderEnvironmentVersions: {
          include: {
            customProviderEnvironment: {
              include: {
                environment: true;
                providerEnvironment: {
                  include: {
                    currentVersion: true;
                  };
                };
              };
            };
          };
        };
        creatorActor: true;
      };
    };
    toEnvironmentVersionBefore: {
      include: {
        deployment: {
          include: {
            commit: true;
            scmRepoPush: {
              include: {
                repo: true;
              };
            };
          };
        };
        providerVersion: true;
        immutableCodeBucket: {
          include: {
            scmRepo: true;
          };
        };
        customProviderEnvironmentVersions: {
          include: {
            customProviderEnvironment: {
              include: {
                environment: true;
                providerEnvironment: {
                  include: {
                    currentVersion: true;
                  };
                };
              };
            };
          };
        };
        creatorActor: true;
      };
    };
    creatorActor: true;
    customProviderDeployment: true;
    scmRepoPush: {
      include: {
        repo: true;
      };
    };
  };
}>;

export type RawCustomProviderDeploymentLogs = Awaited<
  ReturnType<typeof customProviderDeploymentService.getLogs>
>;

export type RawScmRepo = SubspacePrisma.ScmRepoGetPayload<{}>;
export type RawCodeBucket = SubspacePrisma.CodeBucketGetPayload<{
  include: {
    scmRepo: true;
  };
}>;

type SubspaceIntegration = SubspacePrisma.IntegrationGetPayload<{
  include: typeof integrationInclude;
}>;
type SubspaceIntegrationInstance = SubspacePrisma.IntegrationInstanceGetPayload<{
  include: typeof integrationInstanceInclude;
}>;
type SubspaceIntegrationInstanceGroup = SubspacePrisma.IntegrationInstanceGroupGetPayload<{
  include: typeof integrationInstanceGroupInclude;
}>;
type SubspaceIntegrationInstanceGroupProvider =
  SubspacePrisma.IntegrationInstanceGroupProviderGetPayload<{
    include: typeof integrationInstanceGroupProviderInclude;
  }>;
type SubspaceIntegrationInstanceProvider =
  SubspacePrisma.IntegrationInstanceProviderGetPayload<{
    include: typeof integrationInstanceProviderPresentableInclude;
  }>;
type SubspaceIntegrationProvider = SubspacePrisma.IntegrationProviderGetPayload<{
  include: typeof integrationProviderInclude;
}>;
type SubspaceIntegrationSetupSession = SubspacePrisma.IntegrationSetupSessionGetPayload<{
  include: typeof integrationSetupSessionInclude;
}>;
type SubspaceMagicMcpServerProvider = SubspacePrisma.MagicMcpServerProviderGetPayload<{
  include: typeof magicMcpServerProviderInclude;
}>;

export type PresentedProviderAuthMethod = {
  id: string;
  key: string;
  type: 'oauth' | 'token' | 'custom';
  name: string;
  description: string | null;
  capabilities: Record<string, any>;
  inputJsonSchema: Record<string, any> | null;
  outputJsonSchema: Record<string, any> | null;
  scopes:
    | {
        id: string;
        title: string;
        scope: string;
        description?: string | null;
      }[]
    | null;
  adapters?: string[] | null;
  specificationId: string;
  providerId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type PresentedProviderTrigger = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  inputJsonSchema: Record<string, any> | null;
  outputJsonSchema: Record<string, any> | null;
  invocation:
    | {
        type: 'polling';
        intervalSeconds: number;
      }
    | {
        type: 'webhook';
        autoRegistration: {
          status: 'supported' | 'unsupported';
        };
        autoUnregistration: {
          status: 'supported' | 'unsupported';
        };
      };
  providerId: string;
  specificationId: string;
  createdAt: Date;
  updatedAt: Date;
};

type RawProviderAuthConfig = SubspacePrisma.ProviderAuthConfigGetPayload<{
  include: {
    ownerActor: OwnerActorSelect;
    provider: true;
    deployment: true;
    authCredentials: true;
    authMethod: {
      include: {
        specification: {
          omit: {
            value: true;
          };
        };
      };
    };
  };
}>;

type RawProviderAuthCredentials = SubspacePrisma.ProviderAuthCredentialsGetPayload<{
  include: {
    provider: true;
  };
}>;

type RawProviderAuthImport = SubspacePrisma.ProviderAuthImportGetPayload<{
  include: {
    authConfig: {
      include: {
        ownerActor: OwnerActorSelect;
        provider: true;
        deployment: true;
        authCredentials: true;
        authMethod: {
          include: {
            specification: {
              omit: {
                value: true;
              };
            };
          };
        };
      };
    };
  };
}>;

type RawProviderAuthExport = SubspacePrisma.ProviderAuthExportGetPayload<{
  include: {
    authConfig: {
      include: {
        ownerActor: OwnerActorSelect;
        provider: true;
        deployment: true;
        authCredentials: true;
        authMethod: {
          include: {
            specification: {
              omit: {
                value: true;
              };
            };
          };
        };
      };
    };
  };
}>;

type RawProviderSetupSession = SubspacePrisma.ProviderSetupSessionGetPayload<{
  include: {
    ownerActor: OwnerActorSelect;
    identity: true;
    identityCredential: true;
    authConfig: {
      include: {
        ownerActor: OwnerActorSelect;
        provider: true;
        deployment: true;
        authCredentials: true;
        authMethod: {
          include: {
            specification: {
              omit: {
                value: true;
              };
            };
          };
        };
      };
    };
    deployment: true;
    provider: true;
    authMethod: {
      include: {
        specification: {
          omit: {
            value: true;
          };
        };
      };
    };
    authCredentials: true;
    config: {
      include: {
        ownerActor: OwnerActorSelect;
        deployment: true;
        specification: {
          omit: {
            value: true;
          };
        };
        fromVault: {
          include: {
            deployment: true;
          };
        };
      };
    };
    oauthSetup: true;
  };
}>;

type RawAuthConfigEvent = SubspacePrisma.ProviderAuthConfigEventGetPayload<{
  include: {
    authConfig: true;
    authCredentials: true;
    oauthSetup: true;
    provider: true;
    errors: {
      select: {
        id: true;
      };
    };
  };
}>;

type RawAuthConfigError = SubspacePrisma.ProviderAuthConfigErrorGetPayload<{
  include: {
    group: true;
    authConfigEvent: true;
    authConfig: true;
    authCredentials: true;
    oauthSetup: true;
    provider: true;
    issue: true;
  };
}>;

type RawAuthConfigErrorGlobal = SubspacePrisma.ProviderAuthConfigErrorGlobalGetPayload<{
  include: {
    provider: true;
    firstOccurrence: true;
  };
}>;

type RawProviderAuthSchema = {
  provider: SubspacePrisma.ProviderGetPayload<Record<string, never>>;
  authMethod: SubspacePrisma.ProviderAuthMethodGetPayload<Record<string, never>>;
  specification: SubspacePrisma.ProviderSpecificationGetPayload<Record<string, never>>;
};

type RawProviderOAuthSetup = SubspacePrisma.ProviderOAuthSetupGetPayload<{
  include: {
    provider: true;
    deployment: true;
    authCredentials: true;
    authConfig: {
      include: {
        deployment: true;
      };
    };
    authMethod: {
      include: {
        specification: {
          omit: {
            value: true;
          };
        };
      };
    };
  };
}>;

type UserPresenterInput = {
  id: string;
  status: UserStatus;
  type: 'consumer' | UserType;
  email: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  image: PrismaJson.EntityImage;
  createdAt: Date;
  updatedAt: Date;
};

export type NamespaceWithCompartment = Namespace & { compartment: NamespaceCompartment };

export type NamespacePropertyWithNamespace = NamespaceProperty & {
  namespace: NamespaceWithCompartment;
};

export let namespaceType = PresentableType.create<{
  namespace: NamespaceWithCompartment;
}>()('namespace');

export let namespacePropertyType = PresentableType.create<{
  namespaceProperty: NamespacePropertyWithNamespace;
}>()('namespace_property');

export let bootType = PresentableType.create<{
  user: UserPresenterInput;
  organizations: (Organization & {
    member?: OrganizationMember & {
      actor: OrganizationActor & {
        teams: (TeamMember & {
          team: Team;
        })[];
      };
    };
    namespaces: NamespacePropertyWithNamespace[];
  })[];
  projects: (Project & { organization: Organization })[];
  instances: (Instance & { project: Project; organization: Organization })[];
  consumers: (Consumer & {
    profiles: (ConsumerProfile & {
      surface: ConsumerSurface & {
        portal: (Portal & { namespaces: NamespacePropertyWithNamespace[] }) | null;
      };
      instance: Instance & { project: Project };
    })[];
    organization: Organization;
  })[];
}>()('boot');

export let userType = PresentableType.create<{
  user: UserPresenterInput;
}>()('user');

export let projectType = PresentableType.create<{
  project: Project & { organization: Organization };
}>()('project');

export let auditLogType = PresentableType.create<{
  auditLog: AuditLog;
}>()('auditLog');

export let auditLogStreamType = PresentableType.create<{
  auditLogStream: AuditLogStream & {
    organization: Organization;
  };
}>()('auditLogStream');

export let auditLogStreamEventType = PresentableType.create<{
  auditLogStreamEvent: AuditLogStreamEvent & {
    auditLogStream: AuditLogStream;
  };
}>()('auditLogStreamEvent');

export let eventDestinationType = PresentableType.create<{
  eventDestination: EventDestination & {
    organization: Organization;
    webhookDestination: WebhookDestination | null;
    listeners: (EventDestinationListener & { instance: Instance })[];
  };
  // Only passed by the create and rotate-secret controller actions — every other read path (list,
  // get, update, archive) omits this, so `signing_secret` renders as `null` there. Mirrors the
  // API-key "reveal once" convention (`apiKeyPresenter`'s `secret` field).
  revealSecret?: string;
}>()('eventDestination');

export let eventDestinationListenerType = PresentableType.create<{
  listener: EventDestinationListener & {
    eventDestination: EventDestination;
  };
  instance: Instance;
}>()('eventDestinationListener');

export let systemEventType = PresentableType.create<{
  event: SystemEvent & {
    instance: Instance | null;
    chatPayload?: Record<string, any> | null;
    callbackPayload?: Record<string, any> | null;
  };
  organization: Organization;
}>()('event');

export let eventDeliveryType = PresentableType.create<{
  eventDelivery: EventDeliveryIntent & {
    systemEvent: SystemEvent;
    eventDestination: EventDestination;
    instance: Instance | null;
    attempts: EventDeliveryAttempt[];
  };
  organization: Organization;
}>()('eventDelivery');

export let eventDeliveryAttemptType = PresentableType.create<{
  attempt: EventDeliveryAttempt & {
    intent: EventDeliveryIntent & {
      systemEvent: SystemEvent;
      eventDestination: EventDestination;
    };
  };
  // Resolved by the caller rather than inside the presenter: the request/response bodies live in
  // object storage once an attempt is older than a few minutes, so list endpoints leave this unset
  // and only the single-attempt read pays for the fetch.
  details?: PrismaJson.EventDeliveryAttemptDetails | null;
}>()('eventDeliveryAttempt');

export let webhookEventType = PresentableType.create<{
  webhookEvent: { name: string; description: string };
}>()('webhookEvent');

export let organizationConfigType = PresentableType.create<{
  config: OrganizationConfig & {
    type: OrganizationConfigType;
    user: User | null;
    organization: Organization | null;
  };
}>()('organization_config');

export let organizationLayoutType = PresentableType.create<{
  layout: OrganizationLayout & {
    type: OrganizationLayoutType;
    user: User | null;
    organization: Organization | null;
  };
}>()('organization_layout');

export let projectRetentionType = PresentableType.create<{
  project: Project;
}>()('project_retention');

export let organizationAuditLogRetentionType = PresentableType.create<{
  organization: Organization;
}>()('organization_audit_log_retention');

export let projectAuthConfigConfigurationType = PresentableType.create<{
  project: Project;
  allowAuthConfigExport: boolean;
  allowAuthConfigImport: boolean;
  onlyAllowOAuthAuthMethods: boolean;
  consumerAuthClientRegistrationsPerHourLimit: number;
  consumerAuthClientRegistrationsPerMinuteLimit: number;
}>()('project_auth_config_configuration');

export let projectWorkforceConfigurationType = PresentableType.create<{
  project: Project;
}>()('project_workforce_configuration');

export let projectToolCallingConfigurationType = PresentableType.create<{
  project: Project;
  collectOperationDescriptionForToolCalls: boolean;
  messageProcessingTimeoutMs: number;
}>()('project_tool_calling_configuration');

export let projectSessionlessMcpConfigurationType = PresentableType.create<{
  project: Project;
  sessionlessMcpEnabled: boolean;
}>()('project_sessionless_mcp_configuration');

export let projectReducedSubprocessorsConfigurationType = PresentableType.create<{
  project: Project;
  reducedSubprocessors: boolean;
}>()('project_reduced_subprocessors_configuration');

export let projectAiAnalysisConfigurationType = PresentableType.create<{
  project: Project;
  assistantEnabled: boolean;
  reducedSubprocessors: boolean;
  aiAnalysisEnabled: boolean;
  usageReviewsEnabled: boolean;
  skillReviewHoldPending: boolean;
}>()('project_ai_analysis_configuration');

export let projectResourceOwnershipConfigurationType = PresentableType.create<{
  project: Project;
  allowApiAccessToConsumerOwnedResources: boolean;
  allowMemberAccessToConsumerOwnedResources: boolean;
}>()('project_resource_ownership_configuration');

export let projectDataRetentionConfigurationType = PresentableType.create<{
  project: Project;
  dataRetentionLevel: 'full' | 'intent_only' | 'none';
  storeToolCallAttachments: boolean;
  collectErrors: boolean;
  disableCallbacks: boolean;
}>()('project_data_retention_configuration');

export let projectIntegrationNamingConfigurationType = PresentableType.create<{
  project: Project;
  useIntegrationNames: boolean;
}>()('project_integration_naming_configuration');

export let projectSkillSyncConfigurationType = PresentableType.create<{
  project: Project;
}>()('project_skill_sync_configuration');

export let tokenType = PresentableType.create<{
  token: {
    type:
      | 'fine_grained_token'
      | ApiKeyType
      | 'oauth_access_token'
      | 'unknown_token'
      | 'user_auth_token';

    organization?: Organization;
    instance?: Instance & { project: Project };
    actor?: OrganizationActor;
    member?: OrganizationMember & { actor: OrganizationActor };
    user?: User;
  };
}>()('token');

export let consumerOAuthTestAuthorizationType = PresentableType.create<{
  testAuthorization: ConsumerAuthTestAuthorization;
  url: string;
}>()('consumer_oauth_test_authorization');

export let projectBrandType = PresentableType.create<{
  projectBrand: ProjectBrandOverride;
}>()('projectBrand');

export let instanceType = PresentableType.create<{
  instance: Instance & {
    project: Project;
    organization: Organization;
    sandbox?: Sandbox | null;
  };
}>()('instance');

export let instanceListType = PresentableType.create<{
  instances: (Instance & {
    project: Project;
    organization: Organization;
    sandbox?: Sandbox | null;
  })[];
}>()('instanceList');

export let sandboxType = PresentableType.create<{
  sandbox: Sandbox & {
    creatorActor: OrganizationActor & { organization: Organization };
    instance: Instance & { project: Project; organization: Organization };
  };
}>()('sandbox');

export let organizationType = PresentableType.create<{
  organization: Organization;
}>()('organization');

export let organizationInviteType = PresentableType.create<{
  organizationInvite: OrganizationInvite & {
    organization: Organization;
    invitedBy: OrganizationActor;
  };
}>()('organization_invite');

export let organizationMemberType = PresentableType.create<{
  organizationMember: OrganizationMember & {
    organization: Organization;
    actor: OrganizationActor & {
      teams: (TeamMember & { team: Team })[];
    };
    policies?: (AccessPolicyAssignment & {
      accessPolicy: AccessPolicy;
    })[];
    user: { id: string; email: string; name: string; image: PrismaJson.EntityImage };
  };
}>()('organization_member');

export let organizationActorType = PresentableType.create<{
  organizationActor: OrganizationActor & {
    organization: Organization;
    teams?: (TeamMember & { team: Team })[] | null | undefined;
    member?: OrganizationMember | null;
  };
}>()('organization_actor');

export let assistantType = PresentableType.create<{
  assistant: AvailableProductAssistant;
  organization: Organization;
}>()('assistant');

export let assistantConversationType = PresentableType.create<{
  assistantConversation: ProductAssistantConversationWithAssistant;
  organization: Organization;
  instance: Instance;
}>()('assistant_conversation');

export let assistantMessageType = PresentableType.create<{
  assistantConversationItem: ProductAssistantConversationItemWithMessage;
}>()('assistant_message');

export let machineAccessType = PresentableType.create<{
  machineAccess: MachineAccess & {
    organization: Organization | null;
    actor: OrganizationActor | null;
    instance: (Instance & { project: Project }) | null;
    user: User | null;
  };
}>()('machine_access');

export let apiKeyType = PresentableType.create<{
  apiKey: ApiKey & {
    machineAccess: MachineAccess & {
      organization: Organization | null;
      actor: OrganizationActor | null;
      instance: (Instance & { project: Project }) | null;
      user: User | null;
    };
  };
  secret?: ApiKeySecret;
  canReveal: boolean;
}>()('api_key');

export let outpostType = PresentableType.create<{
  outpost: Outpost & { organization: Organization };
}>()('outpost');

export let outpostCredentialType = PresentableType.create<{
  outpost: Outpost;
  credential: OutpostCredential;
  envelope?: string;
}>()('outpost_credential');

export let outpostAccessType = PresentableType.create<{
  access: OutpostAccess & {
    project: Project;
    instance: Instance;
    organization: Organization;
    outpost: Outpost;
  };
}>()('outpost_access');

export let oauthApplicationType = PresentableType.create<{
  oauthApplication: OAuthApplication & {
    organization: Organization | null;
    clientSecrets?: OAuthApplicationClientSecret[] | null;
  };
}>()('oauth_application');

export let oauthApplicationClientSecretType = PresentableType.create<{
  oauthApplicationClientSecret: OAuthApplicationClientSecret;
  secret?: string | null;
}>()('oauth_application_client_secret');

export let oauthInstallationType = PresentableType.create<{
  oauthInstallation: OAuthInstallation & {
    organization: Organization;
    oauthApplication: OAuthApplication & {
      organization: Organization | null;
    };
    serverSideMachineAccess:
      | (MachineAccess & {
          organization: Organization | null;
          actor: OrganizationActor | null;
          instance: (Instance & { project: Project }) | null;
          user: User | null;
        })
      | null;
  };
}>()('oauth_installation');

export let cliDeviceType = PresentableType.create<{
  cliDevice: CliDevice & {
    organization: Organization;
    user: User;
    oauthAuthorization: OAuthAuthorization;
  };
}>()('cli_device');

export let oauthAuthorizationType = PresentableType.create<{
  oauthAuthorization: OAuthAuthorization & {
    oauthApplication: OAuthApplication & {
      organization: Organization | null;
    };
    oauthInstallation: OAuthInstallation & {
      organization: Organization;
      oauthApplication: OAuthApplication & {
        organization: Organization | null;
      };
      serverSideMachineAccess: MachineAccess | null;
    };
    organizationMember: OrganizationMember | null;
    instance: Instance | null;
    consumerProfile:
      | (ConsumerProfile & {
          surface: ConsumerSurface & {
            portal: Portal | null;
          };
        })
      | null;
    machineAccess: MachineAccess & {
      organization: Organization | null;
      actor: OrganizationActor | null;
      instance: (Instance & { project: Project }) | null;
      user: User | null;
    };
    user: User | null;
  };
}>()('oauth_authorization');

export type ConsumerOAuthAuthorizationView = {
  id: string;
  status: 'active' | 'revoked';
  scopes: string[];
  oauthApplication: {
    id: string;
    name: string;
    description: string | null;
    websiteUrl: string | null;
    image: PrismaJson.EntityImage | null;
  };
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
};

export let consumerOAuthAuthorizationType = PresentableType.create<{
  oauthAuthorization: ConsumerOAuthAuthorizationView;
}>()('consumer_oauth_authorization');

export let oauthAuthorizationRequestType = PresentableType.create<{
  oauthAuthorizationRequest: OAuthAuthorizationRequestWithRelations;
}>()('oauth_authorization_request');

export let oauthAuthorizationRequestConsumerTargetType = PresentableType.create<{
  consumerProfile: ConsumerProfile & {
    organization: Organization;
    instance: Instance;
    surface: ConsumerSurface & {
      portal: Portal | null;
    };
  };
}>()('oauth_authorization_request_consumer_target');

export let oauthAuthorizationLogType = PresentableType.create<{
  oauthAuthorizationLog: OAuthAuthorizationLogWithRelations;
}>()('oauth_authorization_log');

export let serviceAccountType = PresentableType.create<{
  serviceAccount: ServiceAccount & {
    organization: Organization;
    portal: Portal | null;
    consumerProfile: ConsumerProfile | null;
    policies?: (AccessPolicyAssignment & {
      accessPolicy: AccessPolicy;
    })[];
    oauthApplication: OAuthApplication & {
      organization: Organization | null;
      clientSecrets?: OAuthApplicationClientSecret[] | null;
    };
  };
}>()('service_account');

export let serviceAccountCredentialType = PresentableType.create<{
  serviceAccountCredential: ServiceAccountCredential & {
    serviceAccount: ServiceAccount & {
      organization: Organization;
      oauthApplication: OAuthApplication & {
        organization: Organization | null;
      };
    };
    oauthAuthorization: OAuthAuthorization & {
      oauthApplication: OAuthApplication & {
        organization: Organization | null;
      };
      oauthInstallation: OAuthInstallation & {
        organization: Organization;
        oauthApplication: OAuthApplication & {
          organization: Organization | null;
        };
        serverSideMachineAccess: MachineAccess | null;
      };
      organizationMember: OrganizationMember | null;
      machineAccess: MachineAccess & {
        organization: Organization | null;
        actor: OrganizationActor | null;
        instance: (Instance & { project: Project }) | null;
        user: User | null;
      };
      user: User | null;
    };
  };
}>()('service_account_credential');

export let fileType = PresentableType.create<{
  file: File & {
    purpose: Prisma.FilePurposeGetPayload<{}>;
    createdByResourceActor?: ResourceActorPresentationRecord | null;
    effectiveStoreId?: string;
    signedDownloadUrl?: string;
  };
}>()('file');

export let fileLinkType = PresentableType.create<{
  fileLink: FileLink & {
    file: File;
  };
}>()('fileLink');

export let documentType = PresentableType.create<{
  document: Prisma.DocumentGetPayload<{
    include: {
      parentDocument: true;
      content: true;
      currentVersion: true;
      file: {
        include: {
          purpose: true;
        };
      };
    };
  }> & {
    createdByResourceActor?: ResourceActorPresentationRecord | null;
    resolvedTitle?: string;
    resolvedContent?: string;
    resolvedAnnotations?: PrismaJson.DocumentAnnotations | null;
    hasDraft?: boolean;
    annotationActors?: ResourceActorPresentationRecord[];
  };
}>()('document');

export let documentEditTokenType = PresentableType.create<{
  token: {
    token: string;
    expiresAt: Date;
    documentId: string;
  };
}>()('document.edit_token');

export let documentPermissionsType = PresentableType.create<{
  permissions: {
    documentId: string;
    isOwner: boolean;
    hasFullAccess: boolean;
    permissions: ('content_read' | 'content_write')[];
    relevantStoreIds: string[];
    readableStoreIds: string[];
    writableStoreIds: string[];
  };
}>()('documentPermissions');

export let documentVersionType = PresentableType.create<{
  documentVersion: Prisma.DocumentVersionGetPayload<{
    include: {
      document: true;
      previousVersion: true;
      content: true;
      documentVersionEditors: {
        include: {
          resourceActor: {
            include: typeof resourceActorPresentationInclude;
          };
        };
      };
    };
  }>;
}>()('documentVersion');

export let documentParticipantType = PresentableType.create<{
  documentParticipant: DocumentParticipant & {
    document: Document;
    resourceActor: ResourceActorPresentationRecord;
    storeParticipant?:
      (StoreParticipant & { primaryResourceActor: ResourceActorPresentationRecord }) | null;
  };
}>()('documentParticipant');

type DocumentCommentPresentationRecord = DocumentComment & {
  resourceActor: ResourceActorPresentationRecord;
};

export let documentCommentType = PresentableType.create<{
  documentComment: DocumentCommentPresentationRecord;
  thread: DocumentCommentThread;
}>()('documentComment');

export let documentCommentThreadType = PresentableType.create<{
  documentCommentThread: DocumentCommentThread & {
    document: Document;
    createdByResourceActor: ResourceActorPresentationRecord;
    resolvedByResourceActor: ResourceActorPresentationRecord | null;
    comments: DocumentCommentPresentationRecord[];
  };
}>()('documentCommentThread');

export let storeType = PresentableType.create<{
  store: Store;
}>()('store');

export let storePermissionsType = PresentableType.create<{
  permissions: {
    storeId: string;
    hasFullAccess: boolean;
    canManageAccess: boolean;
    permissions: ('content_read' | 'content_write')[];
    relevantStoreIds: string[];
    readableStoreIds: string[];
    writableStoreIds: string[];
  };
}>()('storePermissions');

export let storeItemType = PresentableType.create<{
  storeItem: Prisma.StoreItemGetPayload<{
    include: {
      store: {
        select: {
          id: true;
        };
      };
      directory: {
        select: {
          id: true;
          path: true;
          isAutoCreated: true;
        };
      };
      parentDirectory: {
        select: {
          id: true;
          path: true;
          isAutoCreated: true;
        };
      };
      file: {
        include: {
          purpose: true;
        };
      };
      document: {
        include: {
          parentDocument: true;
          content: true;
          currentVersion: true;
          file: {
            include: {
              purpose: true;
            };
          };
        };
      };
    };
  }>;
}>()('storeItem');

export let storeItemListType = PresentableType.create<{
  storeItems: Prisma.StoreItemGetPayload<{
    include: {
      store: {
        select: {
          id: true;
        };
      };
      directory: {
        select: {
          id: true;
          path: true;
          isAutoCreated: true;
        };
      };
      parentDirectory: {
        select: {
          id: true;
          path: true;
          isAutoCreated: true;
        };
      };
      file: {
        include: {
          purpose: true;
        };
      };
      document: {
        include: {
          parentDocument: true;
          content: true;
          currentVersion: true;
          file: {
            include: {
              purpose: true;
            };
          };
        };
      };
    };
  }>[];
}>()('storeItemList');

export type StoreResourceParticipantPresentationRecord = StoreParticipant & {
  store: Store;
  primaryResourceActor: ResourceActorPresentationRecord;
  actors: (StoreParticipantActor & { resourceActor: ResourceActorPresentationRecord })[];
};

export let storeParticipantType = PresentableType.create<{
  storeParticipant: StoreResourceParticipantPresentationRecord & {
    permissions: StoreParticipantPermissions[];
  };
}>()('storeParticipant');

export let skillAgentType = PresentableType.create<{
  skillAgent: Prisma.SkillAgentGetPayload<{
    include: {
      skill: {
        include: {
          store: true;
        };
      };
      storeItem: {
        select: {
          id: true;
          path: true;
        };
      };
      document: {
        select: {
          id: true;
        };
      };
    };
  }>;
}>()('skillAgent');

export let skillFileType = PresentableType.create<{
  skillFile: SkillFile;
  skill: { id: string };
}>()('skillFile');

export let skillFileContentType = PresentableType.create<{
  skillFileContent: SkillFileContent;
  skill: { id: string };
}>()('skillFileContent');

export let skillFileChangeType = PresentableType.create<{
  skillFileChange: SkillFileChangeResult;
  skill: { id: string };
}>()('skillFileChange');

export let skillContentPreviewType = PresentableType.create<{
  skillContentPreview: SkillContentPreview;
}>()('skillContentPreview');

export let skillMcpAvailabilityType = PresentableType.create<{
  skillMcpAvailability: SkillMcpAvailability;
  skill: { id: string };
}>()('skillMcpAvailability');

export let skillConfigurationType = PresentableType.create<{
  skillConfiguration: SkillConfiguration;
}>()('skillConfiguration');

export let skillExportType = PresentableType.create<{
  skillExport: SkillExport & {
    file:
      | (Prisma.FileGetPayload<{
          include: {
            purpose: true;
            createdByResourceActor: {
              include: typeof resourceActorPresentationInclude;
            };
          };
        }> & {
          effectiveStoreId?: string;
          signedDownloadUrl?: string;
        })
      | null;
    fileLink: (FileLink & { file: File }) | null;
    creatorResourceActor: ResourceActorPresentationRecord | null;
  };
}>()('skillExport');

export let skillImportType = PresentableType.create<{
  skillImport: Prisma.SkillImportGetPayload<{
    include: {
      sourceFile: true;
      items: {
        include: {
          skill: true;
        };
      };
    };
  }>;
}>()('skillImport');

export let skillForkSyncType = PresentableType.create<{
  skillForkSync: SkillForkSync & {
    forkSkill: Skill;
    upstreamSkill: Skill;
    generatedMergeRequest: SkillMergeRequest | null;
  };
}>()('skillForkSync');

export let skillMarketplaceType = PresentableType.create<{
  skillMarketplace: Prisma.SkillMarketplaceGetPayload<{
    include: {
      destination: {
        include: {
          syncs: true;
        };
      };
      skillConfiguration: {
        select: {
          id: true;
        };
      };
      plugins: {
        include: {
          skillConfiguration: {
            select: {
              id: true;
            };
          };
          skillPlugin: {
            include: {
              destination: {
                include: {
                  syncs: true;
                };
              };
              skillConfiguration: {
                select: {
                  id: true;
                };
              };
              skillPluginSkills: {
                include: {
                  skillConfiguration: {
                    select: {
                      id: true;
                    };
                  };
                  skill: true;
                };
              };
              skillGroupPlugin: {
                include: {
                  skillGroup: {
                    select: {
                      oid: true;
                      id: true;
                      name: true;
                    };
                  };
                };
              };
            };
          };
        };
      };
    };
  }>;
  accessTags?: AnyAccessTagSelector;
}>()('skillMarketplace');

export let skillMarketplacePluginType = PresentableType.create<{
  skillMarketplacePlugin: SkillMarketplacePlugin & {
    skillConfiguration: {
      id: string;
    } | null;
    skillMarketplace?: {
      id: string;
    } | null;
    skillPlugin?: Prisma.SkillPluginGetPayload<{
      include: {
        destination: {
          include: {
            syncs: true;
          };
        };
        skillConfiguration: {
          select: {
            id: true;
          };
        };
        skillPluginSkills: {
          include: {
            skillConfiguration: {
              select: {
                id: true;
              };
            };
            skill: true;
          };
        };
        skillGroupPlugin: {
          include: {
            skillGroup: {
              select: {
                oid: true;
                id: true;
                name: true;
              };
            };
          };
        };
      };
    }> | null;
  };
  accessTags?: AnyAccessTagSelector;
  pluginAccess?: {
    canUpdate?: boolean;
    canDelete?: boolean;
    readableSkillIds?: Set<string>;
    readableSkillGroupIds?: Set<string>;
  };
}>()('skillMarketplacePlugin');

export let skillMarketplaceRepositoryType = PresentableType.create<{
  skillMarketplaceRepository: SkillMarketplaceRepository & {
    skillMarketplace: SkillMarketplace;
    skillRepository: Prisma.SkillRepositoryGetPayload<{
      include: {
        marketplaceRepository: true;
        pluginRepository: true;
      };
    }> & {
      originRepository: {
        id: string;
        provider: 'github' | 'gitlab' | 'bitbucket';
        externalName: string;
        externalUrl: string;
        externalIsPrivate: boolean;
        defaultBranch: string;
      } | null;
    };
  };
}>()('skillMarketplaceRepository');

export let skillPluginType = PresentableType.create<{
  skillPlugin: Prisma.SkillPluginGetPayload<{
    include: {
      destination: {
        include: {
          syncs: true;
        };
      };
      skillConfiguration: {
        select: {
          id: true;
        };
      };
      skillPluginSkills: {
        include: {
          skillConfiguration: {
            select: {
              id: true;
            };
          };
          skill: true;
        };
      };
      skillGroupPlugin: {
        include: {
          skillGroup: {
            select: {
              oid: true;
              id: true;
              name: true;
            };
          };
        };
      };
    };
  }>;
  accessTags?: AnyAccessTagSelector;
  pluginAccess?: {
    canUpdate?: boolean;
    canDelete?: boolean;
    readableSkillIds?: Set<string>;
    readableSkillGroupIds?: Set<string>;
  };
}>()('skillPlugin');

export let skillPluginRepositoryType = PresentableType.create<{
  skillPluginRepository: SkillPluginRepository & {
    skillPlugin: SkillPlugin;
    skillRepository: Prisma.SkillRepositoryGetPayload<{
      include: {
        marketplaceRepository: true;
        pluginRepository: true;
      };
    }> & {
      originRepository: {
        id: string;
        provider: 'github' | 'gitlab' | 'bitbucket';
        externalName: string;
        externalUrl: string;
        externalIsPrivate: boolean;
        defaultBranch: string;
      } | null;
    };
  };
}>()('skillPluginRepository');

export let skillPluginSkillType = PresentableType.create<{
  skillPluginSkill: SkillPluginSkill & {
    skillConfiguration: {
      id: string;
    } | null;
    skill: Skill;
  };
}>()('skillPluginSkill');

export let skillSyncType = PresentableType.create<{
  skillSync: Prisma.SkillDestinationSyncGetPayload<{
    include: {
      destination: {
        include: {
          skillMarketplace: {
            select: {
              id: true;
              projectOid: true;
            };
          };
          skillPlugin: {
            select: {
              id: true;
              projectOid: true;
            };
          };
        };
      };
      repositoryPropagations: {
        include: {
          skillRepository: true;
        };
      };
    };
  }>;
}>()('skillSync');

export let skillSyncRepositoryChecksType = PresentableType.create<{
  repositoryChecks: SkillSyncRepositoryCheck[];
}>()('skillSyncRepositoryChecks');

export let skillAccessType = PresentableType.create<{
  skill: Skill;
  grants: {
    level: 'read' | 'write' | 'manage';
    inheritedFrom: SkillGroup | null;
    accessTag: AccessTag & {
      consumerGroup: (ConsumerGroup & { personalOwner: ConsumerProfile | null }) | null;
      consumerProfile: ConsumerProfile | null;
    };
  }[];
}>()('skillAccess');

export let skillParticipantType = PresentableType.create<{
  skillParticipant: StoreResourceParticipantPresentationRecord & {
    skill: Skill;
    consumer?: (Consumer & { instanceConsumers: InstanceConsumer[] }) | null;
    hasOrganizationMemberAccess?: boolean;
  };
}>()('skillParticipant');

export let skillVersionType = PresentableType.create<{
  skillVersion: Prisma.SkillVersionGetPayload<{
    include: {
      skill: {
        select: {
          id: true;
          store: {
            select: {
              id: true;
            };
          };
        };
      };
      storeVersion: {
        select: {
          id: true;
        };
      };
    };
  }>;
}>()('skillVersion');

export let skillVersionSnapshotType = PresentableType.create<{
  skillVersionSnapshot: {
    id: string;
    skillId: string;
    storeId: string;
    storeVersionId: string;
    versionNumber: number;
    createdAt: Date;
    items: {
      id: string;
      kind: 'file' | 'document' | 'directory';
      path: string;
      fileId?: string;
      documentId?: string;
      documentVersionId?: string;
      content?: string;
      createdAt: Date;
    }[];
  };
}>()('skillVersionSnapshot');

export let skillMergeRequestType = PresentableType.create<{
  skillMergeRequest: Prisma.SkillMergeRequestGetPayload<{
    include: {
      sourceSkill: true;
      targetSkill: true;
      baseTargetSkillVersion: true;
      requestedSourceSkillVersion: true;
      requestedTargetSkillVersion: true;
      preMergeTargetSkillVersion: true;
      mergedTargetSkillVersion: true;
      rollbackTargetSkillVersion: true;
      createdByResourceActor: {
        include: typeof resourceActorPresentationInclude;
      };
      _count: {
        select: {
          items: true;
          comments: true;
        };
      };
    };
  }>;
}>()('skillMergeRequest');

export let skillMergeRequestItemType = PresentableType.create<{
  skillMergeRequestItem: SkillMergeRequestItem & {
    skillMergeRequest: SkillMergeRequest;
    resolvedByResourceActor: ResourceActorPresentationRecord | null;
  };
}>()('skillMergeRequestItem');

export let skillMergeRequestCommentType = PresentableType.create<{
  skillMergeRequestComment: SkillMergeRequestComment & {
    skillMergeRequestItem: SkillMergeRequestItem | null;
    resourceActor: ResourceActorPresentationRecord;
    inReplyToComment: SkillMergeRequestComment | null;
  };
}>()('skillMergeRequestComment');

export let skillMergeRequestEventType = PresentableType.create<{
  skillMergeRequestEvent: SkillMergeRequestEvent & {
    resourceActor: ResourceActorPresentationRecord | null;
    comment:
      | (SkillMergeRequestComment & {
          skillMergeRequestItem: SkillMergeRequestItem | null;
          resourceActor: ResourceActorPresentationRecord;
          inReplyToComment: SkillMergeRequestComment | null;
        })
      | null;
  };
}>()('skillMergeRequestEvent');

export let skillMergePlanType = PresentableType.create<{
  skillMergePlan: {
    mergeRequest: Prisma.SkillMergeRequestGetPayload<{
      include: {
        sourceSkill: true;
        targetSkill: true;
        baseTargetSkillVersion: true;
        requestedSourceSkillVersion: true;
        requestedTargetSkillVersion: true;
        preMergeTargetSkillVersion: true;
        mergedTargetSkillVersion: true;
        rollbackTargetSkillVersion: true;
        createdByResourceActor: {
          include: typeof resourceActorPresentationInclude;
        };
        _count: {
          select: {
            items: true;
            comments: true;
          };
        };
      };
    }>;
    items: {
      item: SkillMergeRequestItem & {
        skillMergeRequest: SkillMergeRequest;
        resolvedByResourceActor: ResourceActorPresentationRecord | null;
      };
      base?: {
        kind: 'file' | 'document' | 'directory';
        path: string;
        fileId?: string;
        documentId?: string;
        documentTitle?: string;
        documentVersionId?: string;
        content?: string;
      };
      source?: {
        kind: 'file' | 'document' | 'directory';
        path: string;
        fileId?: string;
        documentId?: string;
        documentTitle?: string;
        documentVersionId?: string;
        content?: string;
      };
      target?: {
        kind: 'file' | 'document' | 'directory';
        path: string;
        fileId?: string;
        documentId?: string;
        documentTitle?: string;
        documentVersionId?: string;
        content?: string;
      };
      documentMerge?: {
        baseContent?: string;
        sourceContent?: string;
        targetContent?: string;
        hasConflict: boolean;
      };
    }[];
  };
}>()('skillMergePlan');

export let secretType = PresentableType.create<{
  secret: Secret & { type: SecretType; organization: Organization; instance: Instance };
}>()('secret');

export let keyProviderType = PresentableType.create<{
  keyProvider: import('@metorial/module-secrets').NebulaKeyProvider;
}>()('key_provider');

export let keyProviderErrorType = PresentableType.create<{
  keyProviderError: import('@metorial/module-secrets').NebulaKeyProviderError;
}>()('key_provider_error');

export let keyProviderSetupInfoType = PresentableType.create<{
  setupInfo: import('@metorial/module-secrets').NebulaKeyProviderSetupInfo;
}>()('key_provider_setup_info');

export let keyProviderValidationType = PresentableType.create<{
  validation: import('@metorial/module-secrets').NebulaKeyProviderValidation;
}>()('key_provider_validation');

export let usageType = PresentableType.create<{
  timeline: {
    entityId: string;
    entityType: string;
    ownerId: string;
    entries: {
      ts: Date;
      count: number;
    }[];
  }[];
}>()('usage');

export let instanceUsageTimelineType = PresentableType.create<{
  instanceId: string;
  timeline: import('@metorial/module-usage').UsageTimeline;
}>()('instance.usage.timeline');

export let instanceUsageSummaryType = PresentableType.create<{
  instanceId: string;
  summary: import('@metorial/module-usage').UsageSummary;
}>()('instance.usage.summary');

export let profileType = PresentableType.create<{
  profile: Profile;
}>()('profile');

export let flagsType = PresentableType.create<{
  flags: Flags;
}>()('flags');

export let organizationScopesType = PresentableType.create<{
  scopes: string[];
}>()('organization_scopes');

export let magicMcpServerType = PresentableType.create<{
  magicMcpServer: MagicMcpServer & {
    aliases: MagicMcpServerAlias[];
    accessTagEntities?: (AccessTagEntity & {
      accessTagPolicy: AccessTagPolicy;
      accessTag: AccessTag & {
        consumerGroup:
          | (ConsumerGroup & {
              personalOwner:
                | (ConsumerProfile & {
                    consumer: Consumer;
                  })
                | null;
            })
          | null;
      };
    })[];
    consumerIntegrations: (ConsumerIntegration & {
      consumer: Consumer;
      consumerProfile: ConsumerProfile;
    })[];
    ownerActor: MagicMcpServerOwnerActor;
  };
  integration?: SubspaceIntegration | null;
  integrationInstance?: SubspaceIntegrationInstance | null;
  magicMcpServerProviders?: SubspaceMagicMcpServerProvider[] | null;
  backingStatus?: 'healthy' | 'needs_reconnect' | null;
  portal?: Portal | null;
}>()('magic_mcp.server');

export let magicMcpServerProviderType = PresentableType.create<{
  magicMcpServer: MagicMcpServer;
  magicMcpServerProvider: SubspaceMagicMcpServerProvider;
}>()('magic_mcp.server.provider');

export let magicMcpEndpointType = PresentableType.create<{
  magicMcpEndpoint: MagicMcpEndpoint & {
    consumerProfile: ConsumerProfile | null;
    ownerActor: MagicMcpServerOwnerActor;
    consumerIntegrationEndpoints: (ConsumerIntegrationEndpoint & {
      consumer: Consumer;
      consumerProfile: ConsumerProfile;
    })[];
    members: (MagicMcpEndpointMember & {
      magicMcpServer:
        | (MagicMcpServer & {
            aliases: MagicMcpServerAlias[];
            ownerActor: MagicMcpServerOwnerActor;
          })
        | null;
      connectionAccount:
        | (ConsumerConnectionAccount & {
            serviceAccount?: Pick<ProviderTemplateServiceAccount, 'name'> | null;
          })
        | null;
    })[];
    servers: (MagicMcpEndpointServer & {
      magicMcpServer: MagicMcpServer & {
        aliases: MagicMcpServerAlias[];
        ownerActor: MagicMcpServerOwnerActor;
      };
    })[];
    skillSelections: {
      skill: { id: string } | null;
      skillGroup: { id: string } | null;
    }[];
  };
  portal?: Portal | null;
}>()('magic_mcp.endpoint');

export let magicMcpSessionType = PresentableType.create<{
  magicMcpSession: MagicMcpSession & {
    magicMcpServer:
      | (MagicMcpServer & {
          aliases: MagicMcpServerAlias[];
          ownerActor: MagicMcpServerOwnerActor;
          consumerIntegrations: (ConsumerIntegration & {
            consumer: Consumer;
            consumerProfile: ConsumerProfile;
          })[];
        })
      | null;
    magicMcpEndpoint:
      | (MagicMcpEndpoint & {
          consumerProfile: ConsumerProfile | null;
          ownerActor: MagicMcpServerOwnerActor;
          consumerIntegrationEndpoints: (ConsumerIntegrationEndpoint & {
            consumer: Consumer;
            consumerProfile: ConsumerProfile;
          })[];
          members: (MagicMcpEndpointMember & {
            magicMcpServer:
              | (MagicMcpServer & {
                  aliases: MagicMcpServerAlias[];
                  ownerActor: MagicMcpServerOwnerActor;
                  consumerIntegrations: (ConsumerIntegration & {
                    consumer: Consumer;
                    consumerProfile: ConsumerProfile;
                  })[];
                })
              | null;
            connectionAccount:
              | (ConsumerConnectionAccount & {
                  serviceAccount?: Pick<ProviderTemplateServiceAccount, 'name'> | null;
                })
              | null;
          })[];
          servers: (MagicMcpEndpointServer & {
            magicMcpServer: MagicMcpServer & {
              aliases: MagicMcpServerAlias[];
              ownerActor: MagicMcpServerOwnerActor;
              consumerIntegrations: (ConsumerIntegration & {
                consumer: Consumer;
                consumerProfile: ConsumerProfile;
              })[];
            };
          })[];
          skillSelections: {
            skill: { id: string } | null;
            skillGroup: { id: string } | null;
          }[];
        })
      | null;
    consumerIntegrationSessions: (ConsumerIntegrationSession & {
      consumer: Consumer;
      consumerProfile: ConsumerProfile;
      consumerIntegration: ConsumerIntegration & {
        consumer: Consumer;
        consumerProfile: ConsumerProfile;
      };
    })[];
  };
}>()('magic_mcp.session');

export let magicMcpTokenType = PresentableType.create<{
  magicMcpToken: MagicMcpToken & {
    consumerTokens: (ConsumerToken & {
      consumer: Consumer;
      consumerProfile: ConsumerProfile;
    })[];
    magicMcpServer: MagicMcpServer | null;
    magicMcpEndpoint:
      | (MagicMcpEndpoint & {
          members: MagicMcpEndpointMember[];
          servers: MagicMcpEndpointServer[];
        })
      | null;
    groups: (MagicMcpGroupToken & {
      magicMcpGroup: MagicMcpGroup;
    })[];
  };
}>()('magic_mcp.token');

export let consumerTokenType = PresentableType.create<{
  consumerToken: ConsumerToken & {
    consumer: Consumer;
    consumerProfile: ConsumerProfile;
  };
}>()('consumer.token');

export let consumerIntegrationType = PresentableType.create<{
  consumerIntegration: ConsumerIntegration & {
    consumer: Consumer;
    consumerProfile: ConsumerProfile;
  };
}>()('consumer.integration');

export let consumerIntegrationEndpointType = PresentableType.create<{
  consumerIntegrationEndpoint: ConsumerIntegrationEndpoint & {
    consumer: Consumer;
    consumerProfile: ConsumerProfile;
  };
}>()('consumer.integration_endpoint');

export let consumerIntegrationSessionType = PresentableType.create<{
  consumerIntegrationSession: ConsumerIntegrationSession & {
    consumer: Consumer;
    consumerProfile: ConsumerProfile;
    consumerIntegration: ConsumerIntegration & {
      consumer: Consumer;
      consumerProfile: ConsumerProfile;
    };
  };
}>()('consumer.integration_session');

export let magicMcpGroupType = PresentableType.create<{
  magicMcpGroup: MagicMcpGroup;
}>()('magic_mcp.group');

export let consumerGroupType = PresentableType.create<{
  consumerGroup: ConsumerGroup;
}>()('consumer.group');

export let consumerAccessType = PresentableType.create<{
  consumerAccess: ConsumerAccess & {
    consumerGroup: ConsumerGroup;
    providerTemplate: ProviderTemplate | null;
    magicMcpServer: MagicMcpServer | null;
    skill: Skill | null;
    skillTemplate: SkillTemplate | null;
    skillGroup: SkillGroup | null;
    skillMarketplace: SkillMarketplace | null;
    skillPlugin: SkillPlugin | null;
    listing: ConsumerAccessListing | null;
  };
}>()('consumer.access');

export let consumerAccessListingType = PresentableType.create<{
  consumerAccessListing: ConsumerAccessListing & {
    providerTemplate: ProviderTemplate | null;
    magicMcpServer: MagicMcpServer | null;
    skill: Skill | null;
    skillTemplate: SkillTemplate | null;
    skillGroup: SkillGroup | null;
    skillMarketplace: SkillMarketplace | null;
    skillPlugin: SkillPlugin | null;
    consumerSurfaceProviderGroups: {
      consumerSurfaceProviderGroup: ConsumerSurfaceProviderGroup;
    }[];
  };
}>()('consumer.access_listing');

export let consumerAccessRequestType = PresentableType.create<{
  consumerAccessRequest: ConsumerAccessRequest & {
    consumerProfile: ConsumerProfile & {
      consumer: Consumer;
      personalConsumerGroup: ConsumerGroup;
    };
    providerTemplate: ProviderTemplate | null;
    magicMcpServer: MagicMcpServer | null;
  };
}>()('consumer.access_request');

export let consumerInviteType = PresentableType.create<{
  consumerInvite: ConsumerInvite & {
    consumerProfile: ConsumerProfile;
    invitedBy: OrganizationActor;
    surface: ConsumerSurface & {
      portal: Portal | null;
    };
  };
  portalUrl: string | null;
}>()('consumer.invite');

export let consumerType = PresentableType.create<{
  consumer: InstanceConsumer & {
    consumer: Consumer & {
      user?: User | null;
    };
  };
}>()('consumer');

export let consumerAndProfileType = PresentableType.create<{
  consumer: InstanceConsumer & {
    consumer: Consumer & {
      organizationMember: OrganizationMember | null;
      profiles: (ConsumerProfile & {
        surface: ConsumerSurface;
      })[];
    };
  };
  consumerProfile: ConsumerProfile & {
    consumer: Consumer;
    surface: EnrichedConsumerSurface;
    groups: (ConsumerProfileGroup & {
      group: ConsumerGroup;
    })[];
  };
  assignedConsumerGroups:
    | (ConsumerGroup & {
        assignedVia: 'default' | 'manual' | 'sso' | 'user';
      })[]
    | undefined;
}>()('consumer_and_profile');

export let consumerSurfaceType = PresentableType.create<{
  consumerSurface: EnrichedConsumerSurface;
}>()('consumer.surface');

export let consumerSurfaceProviderGroupType = PresentableType.create<{
  consumerSurfaceProviderGroup: ConsumerSurfaceProviderGroup;
}>()('consumer.surface_provider_group');

export let consumerProfileType = PresentableType.create<{
  consumerProfile: ConsumerProfile & {
    consumer: Consumer & {
      user?: User | null;
    };
    organizationMember?: { id: string } | null;
    surface: EnrichedConsumerSurface & { portal?: { id: string } | null };
    // groups: (ConsumerProfileGroup & {
    //   group: ConsumerGroup;
    // })[];
  };
  instanceConsumer: InstanceConsumer | null;
  assignedConsumerGroups:
    | (ConsumerGroup & {
        assignedVia: 'default' | 'manual' | 'sso' | 'user';
      })[]
    | undefined;
}>()('consumer.profile');

export let consumerSessionType = PresentableType.create<{
  consumerSession: ConsumerSession;
}>()('consumer.session');

export let consumerDeviceType = PresentableType.create<{
  consumerDevice: ConsumerDevice & {
    clients: (ConsumerDeviceClient & {
      mcpClientType: McpClientType;
      excludedMagicMcpServers: { magicMcpServer: Pick<MagicMcpServer, 'id'> }[];
      excludedSkills: { skill: Pick<Skill, 'id'> }[];
    })[];
    consumerProfile: ConsumerProfile;
    detections: ConsumerDeviceDetection[];
  };
  telemetry?: {
    enabled: boolean;
    tokenId: string | null;
    toolDetails: boolean;
    sessionContext: boolean;
    sessionTitles: boolean;
    historyImport: boolean;
    historyImportDays: number;
  };
  monitor?: DeviceMonitor;
  install?: { connectionMode: ConsumerDeviceConnectionMode };
}>()('consumer.device');

export let consumerDeviceDetectionReportType = PresentableType.create<{
  consumerDevice: ConsumerDevice & { detections: ConsumerDeviceDetection[] };
  applied: boolean;
}>()('consumer.device.detection_report');

export let consumerDeviceDetectionCatalogType = PresentableType.create<{
  catalog: DetectionCatalog;
}>()('consumer.device.detection_catalog');

export let consumerDeviceSettingsType = PresentableType.create<{
  instance: Pick<Instance, 'id'>;
  settings: ConsumerDeviceSettings | null;
}>()('consumer.device_settings');

export type AiToolTelemetry = { lastUsedAt: Date | null };

export let aiToolType = PresentableType.create<{
  aiTool: AiToolSummary;
  telemetry: AiToolTelemetry | null;
}>()('ai_tool');

export let aiToolDetectionType = PresentableType.create<{
  detection: ConsumerDeviceDetection & {
    consumerDevice: Pick<ConsumerDevice, 'id' | 'name' | 'os' | 'detectionReportedAt'> & {
      consumerProfile: Pick<ConsumerProfile, 'id'> & {
        consumer: Pick<Consumer, 'id' | 'name' | 'email'>;
      };
    };
  };
  policyStatus: AiToolPolicyStatus;
  telemetry: AiToolTelemetry | null;
}>()('ai_tool.detection');

export let consumerDeviceTelemetryTokenType = PresentableType.create<{
  consumerDevice: Pick<ConsumerDevice, 'id'>;
  ingestToken: AgentTrackingIngestToken;
  secret: string;
  ingestUrl: string;
  expiresAt: Date | null;
}>()('consumer.device.telemetry_token');

export let agentTrackingIngestSourceType = PresentableType.create<{
  ingestSource: AgentTrackingIngestSource;
  ingestUrl: string | null;
  lastUsedAt: Date | null;
  lastUsedStatus: 'used' | 'never_used' | 'unknown';
  secret: string | null;
}>()('agent_tracking.ingest_source');

export let agentTrackingViewType = PresentableType.create<{
  view: AgentTrackingViewRecord;
}>()('agent_tracking.view');

export let agentTrackingSpendTimelineType = PresentableType.create<{
  timeline: AgentTrackingSpendTimeline;
}>()('agent_tracking.spend_timeline');

export let agentTrackingSpendBreakdownType = PresentableType.create<{
  breakdown: AgentTrackingSpendBreakdown;
}>()('agent_tracking.spend_breakdown');

export let agentTrackingSpendReportType = PresentableType.create<{
  report: AgentTrackingSpendReport;
}>()('agent_tracking.spend_report');

export let agentTrackingSessionType = PresentableType.create<{
  session: AgentTrackingSessionView;
}>()('agent_tracking.session');

export let agentTrackingSessionDetailType = PresentableType.create<{
  session: AgentTrackingSessionDetail;
}>()('agent_tracking.session_detail');

export let agentTrackingSessionToolCallsType = PresentableType.create<{
  toolCalls: AgentTrackingSessionToolCalls;
}>()('agent_tracking.session_tool_calls');

export let agentTrackingToolCallSessionType = PresentableType.create<{
  toolCallSession: AgentTrackingToolCallSession;
}>()('agent_tracking.tool_call_session');

export let agentTrackingFilterValuesType = PresentableType.create<{
  filterValues: AgentTrackingFilterValues;
}>()('agent_tracking.filter_values');

export let agentTrackingMemberType = PresentableType.create<{
  member: AgentTrackingSeenMember;
  listTruncated: boolean;
}>()('agent_tracking.member');

export let agentTrackingMemberInsightsType = PresentableType.create<{
  insights: AgentTrackingMemberInsights;
}>()('agent_tracking.member_insights');

export let agentTrackingSkillUsageType = PresentableType.create<{
  usage: AgentTrackingSkillUsage;
}>()('agent_tracking.skill_usage');

export let agentTrackingMcpServerUsageType = PresentableType.create<{
  usage: AgentTrackingMcpServerUsage;
}>()('agent_tracking.mcp_server_usage');

export let agentTrackingProviderCallsType = PresentableType.create<{
  providerCalls: AgentTrackingProviderCalls;
}>()('agent_tracking.provider_calls');

export let agentTrackingSetupStatusType = PresentableType.create<{
  setupStatus: AgentTrackingSetupStatus;
}>()('agent_tracking.setup_status');

export let agentTrackingCoverageType = PresentableType.create<{
  coverage: AgentTrackingCoverage;
}>()('agent_tracking.coverage');

export let agentTrackingOrganizationSettingsType = PresentableType.create<{
  settings: AgentTrackingOrganizationSettingsValues;
  serviceStatus: AgentTrackingSettingsServiceStatus;
}>()('agent_tracking.organization_settings');

export let agentTrackingProjectSettingsType = PresentableType.create<{
  settings: AgentTrackingProjectSettingsValues;
  serviceStatus: AgentTrackingSettingsServiceStatus;
  retentionDefaults: typeof serviceRetentionDefaults;
}>()('agent_tracking.project_settings');

export let agentTrackingInstanceSettingsType = PresentableType.create<{
  settings: AgentTrackingInstanceSettingsValues;
  serviceStatus: AgentTrackingSettingsServiceStatus;
  privacy: AgentTrackingPrivacy;
}>()('agent_tracking.instance_settings');

export let consumerProviderType = PresentableType.create<{
  consumerProvider: ConsumerProviderCatalogEntry;
  tenant: SubspacePrisma.TenantGetPayload<{}>;
}>()('consumer.provider');

export let consumerActivityAgentType = PresentableType.create<ConsumerActivityAgent>()(
  'consumer.activity_agent'
);

export let consumerActivitySessionConnectionType =
  PresentableType.create<ConsumerActivitySessionConnection>()(
    'consumer.activity_session_connection'
  );

export let portalOAuthClientType = PresentableType.create<{
  portalAuthClient: ConsumerAuthClient & {
    consumerAuthClientSurfaces: (ConsumerAuthClientSurface & {
      consumerSurface: ConsumerSurface & {
        portal: Portal | null;
      };
    })[];
    skillPlugin: SkillPlugin | null;
    magicMcpServer: MagicMcpServer | null;
    magicMcpEndpoint: MagicMcpEndpoint | null;
  };
}>()('portal.oauth_client');

export let portalOAuthAuthorizationType = PresentableType.create<{
  portalOAuthAuthorization: ConsumerAuthAttempt & {
    consumerAuthClient: ConsumerAuthClient & {
      consumerAuthClientSurfaces: (ConsumerAuthClientSurface & {
        consumerSurface: ConsumerSurface & {
          portal: Portal | null;
        };
      })[];
      skillPlugin: SkillPlugin | null;
      magicMcpServer: MagicMcpServer | null;
      magicMcpEndpoint: MagicMcpEndpoint | null;
    };
    consumerProfile: ConsumerProfile | null;
    magicMcpEndpoint: MagicMcpEndpoint | null;
    skillPlugin:
      | (SkillPlugin & {
          organization: Organization;
          instance: Instance & {
            project: Project;
            organization: Organization;
          };
        })
      | null;
    skillPluginSupportedProviderIds?: string[];
  };
}>()('portal.oauth_authorization');

export let portalType = PresentableType.create<{
  portal: Portal & {
    surface: EnrichedConsumerSurface;
    organization: Organization;
  };
  portalUrl: string;
  namespaces?: NamespacePropertyWithNamespace[];
}>()('portal');

export let providerTemplateType = PresentableType.create<{
  providerTemplate: EnrichedProviderTemplate;
}>()('provider.template');

// export let consumerAuthFactorType = PresentableType.create<{
//   consumerAuthFactor: ConsumerSurfaceAuthFactor;
// }>()('consumer.auth_factor');

// export let consumerGroupType = PresentableType.create<{
//   consumerGroup: ConsumerGroup;
// }>()('consumer.group');

// export let consumerAccessType = PresentableType.create<{
//   consumerAccess: ConsumerAccess & {
//     consumerGroup: ConsumerGroup;
//     serverDeploymentTemplate: (ServerDeploymentTemplate & { server: Server }) | null;
//   };
// }>()('consumer.access');

// export let consumerServerRequestType = PresentableType.create<{
//   consumerServerRequest: ConsumerServerRequest & {
//     server: Server;
//     consumerProfile: ConsumerProfile;
//   };
// }>()('consumer.server_request');

// export let consumerProfileType = PresentableType.create<{
//   consumerProfile: ConsumerProfile & {
//     consumer: Consumer;
//     groups: (ConsumerProfileGroup & {
//       group: ConsumerGroup;
//     })[];
//   };
//   assignedConsumerGroups:
//     | (ConsumerGroup & {
//         assignedVia: 'default' | 'manual' | 'sso' | 'user';
//       })[]
//     | undefined;
// }>()('consumer.profile');

// export let consumerSessionType = PresentableType.create<{
//   consumerSession: ConsumerSession;
// }>()('consumer.session');

export let teamType = PresentableType.create<{
  team: Team & {
    organization: Organization;
    projects: (TeamProject & { project: Project })[];
    policies?: (AccessPolicyAssignment & {
      accessPolicy: AccessPolicy;
    })[];
  };
}>()('management.team');

export let accessRoleType = PresentableType.create<{
  accessRole: AccessRole & {
    organization: Organization;
  };
}>()('management.access_role');

export let accessRoleVersionType = PresentableType.create<{
  accessRoleVersion: AccessRoleVersion & {
    accessRole: AccessRole & {
      organization: Organization;
    };
  };
}>()('management.access_role_version');

export let accessPolicyType = PresentableType.create<{
  accessPolicy: AccessPolicy & {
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
}>()('management.access_policy');

export let accessPolicyVersionType = PresentableType.create<{
  accessPolicyVersion: AccessPolicyVersion & {
    accessPolicy: AccessPolicy & {
      organization: Organization;
    };
    document: PolicyDocument;
  };
}>()('management.access_policy_version');

export let accessPolicyPreviewType = PresentableType.create<{
  accessPolicy: AccessPolicy;
}>()('management.access_policy#preview');

export let oauthScopePermissionsType = PresentableType.create<{
  permissions: {
    identifier: string;
    name: string;
    description: string;
    dependencies: string[];
  }[];
}>()('management.oauth.scopes');

export let publisherType = PresentableType.create<{
  publisher: Awaited<ReturnType<typeof publisherService.getPublisherById>>;
}>()('publisher');

export let agentType = PresentableType.create<{
  agent: SubspacePrisma.AgentGetPayload<{ include: { actor: true } }>;
}>()('agent');

export let agentInstanceType = PresentableType.create<{
  agentInstance: SubspacePrisma.AgentInstanceGetPayload<{
    include: {
      agent: true;
      agentClient: true;
      agentClientRegistration: true;
    };
  }>;
}>()('agent.instance');

export let providerVersionType = PresentableType.create<{
  version: RawProviderVersion;
}>()('version');

export let providerType = PresentableType.create<{
  provider: RawProvider | NonNullable<RawCustomProvider['provider']>;
  tenant: SubspacePrisma.TenantGetPayload<{}>;
}>()('provider');

export let identityType = PresentableType.create<{
  identity: RawIdentity;
}>()('identity');

export let identityActorType = PresentableType.create<{
  identityActor: RawIdentityActor;
}>()('identity.actor');

export let identityCredentialType = PresentableType.create<{
  identityCredential: RawIdentityCredential;
}>()('identity.credential');

export let identityDelegationType = PresentableType.create<{
  identityDelegation: RawIdentityDelegation;
}>()('identity.delegation');

export let identityDelegationConfigType = PresentableType.create<{
  identityDelegationConfig: RawIdentityDelegationConfig;
}>()('identity.delegation_config');

export let identityDelegationRequestType = PresentableType.create<{
  identityDelegationRequest: RawIdentityDelegationRequest;
}>()('identity.delegation_request');

export let providerTypeType = PresentableType.create<{
  providerType: RawProvider['type'];
  provider: RawProvider;
  tenant?: SubspacePrisma.TenantGetPayload<{}>;
  oauthCallbackUrl?: string | null;
}>()('provider.type');

export let providerListingCategoryType = PresentableType.create<{
  category: SubspacePrisma.ProviderListingCategoryGetPayload<{}>;
}>()('category');

export let providerListingCollectionType = PresentableType.create<{
  collection: SubspacePrisma.ProviderListingCollectionGetPayload<{}>;
}>()('collection');

export let providerListingGroupType = PresentableType.create<{
  group: SubspacePrisma.ProviderListingGroupGetPayload<{}>;
}>()('group');

export let providerListingType = PresentableType.create<{
  providerListing: RawProviderListing;
  tenant: SubspacePrisma.TenantGetPayload<{}>;
}>()('providerListing');

export let providerToolType = PresentableType.create<{ tool: RawProviderTool }>()('tool');

export let providerToolsType = PresentableType.create<{
  items: RawProviderTool[];
}>()('provider.tools');

export let providerTriggerType = PresentableType.create<{
  trigger: RawProviderTrigger | PresentedProviderTrigger;
}>()('provider.capabilities.trigger');

export let providerAuthMethodType = PresentableType.create<{
  authMethod: RawProviderAuthMethod | PresentedProviderAuthMethod;
}>()('provider.capabilities.auth_method');

export let providerSpecificationType = PresentableType.create<{
  specification: RawProviderSpecification;
}>()('specification');

export let providerSpecificationChangeNotificationType = PresentableType.create<{
  notification: RawProviderSpecificationChangeNotification;
}>()('provider.specification_change_notification');

export let monitorType = PresentableType.create<{
  monitor: SubspacePrisma.MonitorGetPayload<{
    include: {
      protoGuardFilter: true;
      provider: true;
    };
  }>;
}>()('monitor');

export let monitorAlertType = PresentableType.create<{
  alert: SubspacePrisma.MonitorAlertGetPayload<{
    include: {
      monitor: {
        include: {
          protoGuardFilter: true;
          provider: true;
        };
      };
      protoGuardAlert: {
        include: {
          run: true;
          instances: {
            include: { filter: true };
          };
        };
      };
      specificationChangeNotification: {
        include: {
          version: { include: { provider: true } };
          deploymentConfigPair: true;
          versionSpecificationChange: {
            include: {
              fromSpecification: true;
              toSpecification: true;
              fromVersion: true;
              toVersion: true;
            };
          };
          pairSpecificationChange: {
            include: {
              fromSpecification: true;
              toSpecification: true;
              fromPairVersion: { include: { version: true } };
              toPairVersion: { include: { version: true } };
            };
          };
        };
      };
      monitorAlertEvents: true;
      monitorAlertRecipients: {
        include: { recipient: true };
      };
    };
  }>;
}>()('monitor.alert');

export let protoGuardAlertType = PresentableType.create<{
  alert: SubspacePrisma.ProtoGuardAlertGetPayload<{
    include: {
      run: true;
      session: true;
      message: true;
      connection: true;
      providerRun: true;
      issue: true;
      instances: {
        include: { filter: true };
      };
    };
  }>;
}>()('protoguard.alert');

export let protoGuardConfigType = PresentableType.create<{
  config: {
    enabled: boolean;
    alertProbabilityThreshold: number;
    alertFilterCountThreshold: number;
    filters: {
      filter: SubspacePrisma.ProtoGuardFilterGetPayload<{}>;
      enabled: boolean;
      alertConfidenceThreshold: number;
    }[];
  };
}>()('protoguard.filter_config');

export let protoGuardSuppressionType = PresentableType.create<{
  suppression: SubspacePrisma.ProtoGuardSuppressionGetPayload<{
    include: { filter: true; provider: true };
  }>;
}>()('protoguard.suppression');

export let deploymentPreviewType = PresentableType.create<{
  deployment: RawProviderDeploymentPreview;
}>()('deploymentPreview');

export let configPreviewType = PresentableType.create<{
  config: RawProviderConfigPreview;
}>()('configPreview');

export let authConfigPreviewType = PresentableType.create<{
  authConfig: Pick<
    SubspacePrisma.ProviderAuthConfigGetPayload<{}>,
    'id' | 'isDefault' | 'name' | 'description' | 'metadata' | 'createdAt' | 'updatedAt'
  > & {
    providerId: string;
  };
}>()('configPreview');

export let providerDeploymentType = PresentableType.create<{
  deployment: RawProviderDeployment;
}>()('deployment');

export let providerConfigVaultType = PresentableType.create<{
  configVault: RawProviderConfigVault;
}>()('configVault');

// Optional so presenting rows loaded without the relation keeps working.
type PublicMcpOwnerRef = { ownerPublicMcpServer?: { id: string } | null };

export let providerConfigType = PresentableType.create<{
  config: RawProviderConfig & PublicMcpOwnerRef;
}>()('config');

export let providerAuthConfigType = PresentableType.create<{
  authConfig: RawProviderAuthConfig & PublicMcpOwnerRef;
}>()('provider.auth_config');

export let providerAuthConfigEventType = PresentableType.create<{
  authConfigEvent: RawAuthConfigEvent;
}>()('provider.auth_config_event');

export let providerAuthConfigErrorType = PresentableType.create<{
  authConfigError: RawAuthConfigError;
}>()('provider.auth_config_error');

export let providerAuthConfigErrorGroupType = PresentableType.create<{
  authConfigErrorGroup: RawAuthConfigErrorGlobal;
}>()('provider.auth_config_error_group');

export let providerAuthCredentialsType = PresentableType.create<{
  authCredentials: RawProviderAuthCredentials;
}>()('provider.auth_credentials');

type RawPublicMcpServer = SubspacePrisma.PublicMcpServerGetPayload<{
  include: {
    provider: true;
    deployment: true;
    ownerActor: OwnerActorSelect;
  };
}>;

type RawPublicMcpServerGrant = SubspacePrisma.PublicMcpServerGrantGetPayload<{
  include: {
    client: true;
    publicMcpServer: true;
  };
}>;

export let publicMcpServerType = PresentableType.create<{
  publicMcpServer: RawPublicMcpServer;
}>()('publicMcpServer');

export let publicMcpServerGrantType = PresentableType.create<{
  grant: RawPublicMcpServerGrant;
}>()('publicMcpServerGrant');

export let publicMcpServerClientType = PresentableType.create<{
  client: SubspacePrisma.PublicMcpServerClientGetPayload<{}>;
}>()('publicMcpServerClient');

export let publicMcpServerSlugAvailabilityType = PresentableType.create<{
  slug: string;
  isAvailable: boolean;
}>()('publicMcpServerSlugAvailability');

export let providerSetupSessionType = PresentableType.create<{
  setupSession: RawProviderSetupSession & PublicMcpOwnerRef;
}>()('setupSession');

export let providerSetupSessionEmailType = PresentableType.create<{
  setupSessionEmail: SubspacePrisma.ProviderSetupSessionEmailGetPayload<{
    include: typeof providerSetupSessionEmailInclude;
  }>;
  deduplicated?: boolean;
  hideMemberRecipientEmail?: boolean;
}>()('setupSessionEmail');

export let providerAuthImportType = PresentableType.create<{
  authImport: RawProviderAuthImport;
}>()('authImport');

export let providerAuthExportType = PresentableType.create<{
  authExport: RawProviderAuthExport;
  value?: Record<string, any>;
}>()('authExport');

type RawSessionTemplateProvider = SubspacePrisma.SessionTemplateProviderGetPayload<{
  include: {
    provider: true;
    deployment: true;
    config: true;
    authConfig: true;
    integrationInstanceProvider: true;
    integrationInstanceGroupProvider: true;
    sessionTemplate: {
      include: {
        integrationInstance: true;
        integrationInstanceGroup: true;
      };
    };
  };
}>;

type RawSessionTemplate = SubspacePrisma.SessionTemplateGetPayload<{
  include: {
    identityActor: true;
    ownerActor: OwnerActorSelect;
    identity: true;
    integrationInstance: true;
    integrationInstanceGroup: true;
    providers: {
      include: {
        provider: true;
        deployment: true;
        config: true;
        authConfig: true;
        integrationInstanceProvider: true;
        integrationInstanceGroupProvider: true;
        sessionTemplate: {
          include: {
            integrationInstance: true;
            integrationInstanceGroup: true;
          };
        };
      };
    };
  };
}>;

export let sessionTemplateType = PresentableType.create<{
  sessionTemplate: RawSessionTemplate;
}>()('sessionTemplate');

export let sessionTemplateProviderType = PresentableType.create<{
  sessionTemplateProvider: RawSessionTemplateProvider;
}>()('sessionTemplateProvider');

export let skillType = PresentableType.create<{
  skill: SkillResource;
}>()('skill');

export let skillGroupType = PresentableType.create<{
  skillGroup: SkillGroupResource;
}>()('skill.group');

export let skillPluginSkillGroupMatchType = PresentableType.create<{
  skillGroupMatch: {
    skillPlugin: { id: string };
    skillGroup: { id: string; name: string };
    sharedSkillCount: number;
    skillsToAdd: { id: string }[];
    skillsToRemove: { id: string }[];
  };
}>()('skill.plugin.skill_group_match');

export let skillGroupItemType = PresentableType.create<{
  skillGroupItem: SkillGroupItemResource;
}>()('skill.group.item');

export let skillItemType = PresentableType.create<{
  skillItem: SkillItemResource;
}>()('skill.item');

export let skillTemplateType = PresentableType.create<{
  skillTemplate: SkillTemplateResource;
}>()('skill.template');

export let skillTemplateItemType = PresentableType.create<{
  skillTemplateItem: SkillTemplateItemResource;
}>()('skill.template.item');

type RawIntegrationInternetGateway = SubspacePrisma.IntegrationInternetGatewayGetPayload<{}>;

type RawIntegrationEnclave = SubspacePrisma.IntegrationEnclaveGetPayload<{
  include: {
    enclaveEnvironment: true;
    internetGateway: { select: { id: true } };
    providerDeployment: { select: { id: true } };
  };
}>;

type RawFirewall = SubspacePrisma.FirewallGetPayload<{
  include: {
    networkPolicyLinks: {
      include: {
        networkPolicy: {
          include: { currentVersion: true };
        };
      };
    };
  };
}>;

type RawIntegrationFirewallAssignment =
  SubspacePrisma.IntegrationFirewallAssignmentGetPayload<{
    include: {
      firewall: { select: { id: true; slug: true; name: true } };
      enclave: { select: { id: true; slug: true; name: true } };
      provider: {
        select: { id: true; slug: true; name: true; prettySlug: true };
      };
      internetGateway: { select: { id: true; name: true } };
    };
  }>;

type RawNetworkPolicy = SubspacePrisma.NetworkPolicyGetPayload<{
  include: {
    currentVersion: true;
    firewallLinks: {
      include: {
        firewall: { select: { id: true } };
      };
    };
  };
}>;

export let integrationInternetGatewayType = PresentableType.create<{
  internetGateway: RawIntegrationInternetGateway;
  maskPublicIp?: boolean;
}>()('integration.internet_gateway');

export let integrationInternetGatewayNetworkLogsType = PresentableType.create<{
  logs: IntegrationInternetGatewayNetworkLogsResponse;
}>()('integration.internet_gateway.network_logs');

export let ownershipAccessType = PresentableType.create<{
  ownershipAccess: { isRestrictedByProject: boolean; ownActorIds: string[] };
}>()('ownershipAccess');

export let resourceCountsType = PresentableType.create<{
  resources: {
    resource: string;
    count: number;
  }[];
}>()('resourceCounts');

export let integrationEnclaveType = PresentableType.create<{
  enclave: RawIntegrationEnclave;
}>()('integration.enclave');

export let firewallType = PresentableType.create<{
  firewall: RawFirewall;
}>()('networking.firewall');

export let integrationFirewallAssignmentType = PresentableType.create<{
  firewallAssignment: RawIntegrationFirewallAssignment;
}>()('integration.firewall_assignment');

export let networkPolicyType = PresentableType.create<{
  networkPolicy: RawNetworkPolicy;
}>()('networking.network_policy');

export let networkPolicyRuleType = PresentableType.create<{
  rule: PrismaJson.NetworkPolicyRule;
}>()('networking.network_policy.rule');

type SandboxResolved<F extends (...args: any[]) => Promise<any>> = Awaited<ReturnType<F>>;

type SandboxPageItem<F extends (...args: any[]) => Promise<{ items: any[] }>> =
  SandboxResolved<F>['items'][number];

export let sandboxRegionType = PresentableType.create<{
  region: SandboxRegion;
}>()('sandbox.region');

export let sandboxSpecType = PresentableType.create<{
  spec: SandboxResolved<typeof sandboxSpecService.get>;
  available: boolean;
}>()('sandbox.spec');

export let sandboxMachineType = PresentableType.create<{
  machine: SandboxResolved<typeof sandboxMachineService.get>;
}>()('sandbox.machine');

export let sandboxMachineInstanceType = PresentableType.create<{
  machine: SandboxMachineWithTenant;
  instance: SandboxResolved<typeof sandboxMachineInstanceService.get>;
}>()('sandbox.machine.instance');

export let sandboxMachineOperationType = PresentableType.create<{
  operation: SandboxResolved<typeof sandboxMachineOperationService.get>;
}>()('sandbox.machine.operation');

export let sandboxMachineEventType = PresentableType.create<{
  event: SandboxResolved<typeof sandboxMachineEventService.get>;
}>()('sandbox.machine.event');

export let sandboxMachineErrorType = PresentableType.create<{
  error: SandboxResolved<typeof sandboxMachineErrorService.get>;
}>()('sandbox.machine.error');

export let sandboxMachineUsageType = PresentableType.create<{
  sample: SandboxPageItem<GenesisInternalClient['machine']['usage']>;
}>()('sandbox.machine.usage');

export let sandboxMachineUsageTimelineType = PresentableType.create<{
  usage: SandboxResolved<typeof sandboxMachineUsageService.timeline>;
}>()('sandbox.machine.usage.timeline');

export let sandboxMachineUsageSummaryType = PresentableType.create<{
  usage: SandboxResolved<typeof sandboxMachineUsageService.summary>;
}>()('sandbox.machine.usage.summary');

export let sandboxMachineAccessType = PresentableType.create<{
  access: SandboxResolved<typeof sandboxMachineAccessService.createShellAccess>;
  scope: 'shell' | 'files' | 'port';
  ports: number[] | '*' | null;
}>()('sandbox.machine.access');

export let sandboxMachineExecResultType = PresentableType.create<{
  result: SandboxResolved<typeof sandboxMachineAccessService.execCommand>;
}>()('sandbox.machine.exec_result');

export let sandboxDiskType = PresentableType.create<{
  disk: SandboxResolved<typeof sandboxDiskService.get>;
}>()('sandbox.disk');

export let sandboxDiskMountType = PresentableType.create<{
  mount: SandboxPageItem<GenesisInternalClient['disk']['mounts']>;
}>()('sandbox.disk.mount');

export let sandboxDiskResizeType = PresentableType.create<{
  resize: SandboxResolved<typeof sandboxDiskResizeService.get>;
}>()('sandbox.disk.resize');

export let sandboxImageType = PresentableType.create<{
  image: SandboxResolved<typeof sandboxImageService.get>;
}>()('sandbox.image');

export let sandboxImageVersionType = PresentableType.create<{
  image: SandboxResolved<typeof sandboxImageService.get>;
  version: SandboxResolved<typeof sandboxImageVersionService.get>;
}>()('sandbox.image.version');

export let sandboxImageBuildType = PresentableType.create<{
  build: SandboxResolved<typeof sandboxImageBuildService.get>;
}>()('sandbox.image.build');

export let sandboxLogLinesType = PresentableType.create<{
  logs: SandboxResolved<typeof sandboxMachineInstanceService.logs>;
}>()('sandbox.log_lines');

type AiGatewayResolved<F extends (...args: any[]) => Promise<any>> = Awaited<ReturnType<F>>;

export let aiGatewayConfigType = PresentableType.create<{
  config: AiGatewayResolved<typeof aiGatewayConfigService.get>;
}>()('ai_gateway.config');

export let aiGatewayTokenType = PresentableType.create<{
  gatewayToken: AiGatewayToken;
  consumer: AiGatewayConsumer | null;
  secret?: string;
}>()('ai_gateway.token');

export let aiGatewayLimitType = PresentableType.create<{
  limit: AiGatewayLimit;
  consumer: AiGatewayConsumer | null;
}>()('ai_gateway.limit');

export let aiGatewayRulesetType = PresentableType.create<{
  ruleset: AiGatewayRuleset;
}>()('ai_gateway.ruleset');

export let aiGatewayRulesetAssignmentType = PresentableType.create<{
  assignment: AiGatewayRulesetAssignment;
}>()('ai_gateway.ruleset_assignment');

export let aiGatewayEffectiveRulesType = PresentableType.create<{
  rules: AiGatewayEffectiveRules;
}>()('ai_gateway.effective_rules');

export let aiGatewayModelAccessRuleType = PresentableType.create<{
  rule: AiGatewayModelAccessRule;
  consumer: AiGatewayConsumer | null;
}>()('ai_gateway.model_access_rule');

export let aiGatewayModelAccessRuleBatchType = PresentableType.create<{
  batch: AiGatewayModelAccessRuleBatch;
  consumer: AiGatewayConsumer | null;
}>()('ai_gateway.model_access_rule_batch');

export let aiGatewayModelAccessPolicyType = PresentableType.create<{
  policy: AiGatewayModelAccessPolicy;
}>()('ai_gateway.model_access_policy');

export let aiGatewayModelAccessRuleDeletionType = PresentableType.create<{
  rules: { rule: AiGatewayModelAccessRule; consumer: AiGatewayConsumer | null }[];
}>()('ai_gateway.model_access_rule_deletion');

export let aiGatewayModelAccessTargetSearchType = PresentableType.create<{
  targets: AiGatewayModelAccessTarget[];
}>()('ai_gateway.model_access_target_search');

export let aiGatewayModelAccessEvaluationType = PresentableType.create<{
  evaluation: AiGatewayModelAccessEvaluation;
}>()('ai_gateway.model_access_evaluation');

export let aiGatewayLimitAlertType = PresentableType.create<{
  limitAlert: AiGatewayLimitAlert;
  consumer: AiGatewayConsumer | null;
  members: AiGatewayAlertMember[];
  status: AiGatewayLimitAlertStatus;
}>()('ai_gateway.limit_alert');

export let aiGatewayLimitAlertTriggerType = PresentableType.create<{
  trigger: AiGatewayLimitAlertTrigger;
}>()('ai_gateway.limit_alert_trigger');

export let aiGatewayAlertRecipientType = PresentableType.create<{
  recipient: AiGatewayAlertRecipient;
  member: AiGatewayAlertMember | null;
}>()('ai_gateway.alert_recipient');

export let aiGatewayProviderConnectionType = PresentableType.create<{
  connection: AiGatewayProviderConnection;
}>()('ai_gateway.provider_connection');

export let aiGatewayVirtualModelType = PresentableType.create<{
  virtualModel: AiGatewayVirtualModel;
}>()('ai_gateway.virtual_model');

export let aiGatewayVirtualModelVersionType = PresentableType.create<{
  version: AiGatewayVirtualModelVersion;
}>()('ai_gateway.virtual_model.version');

export let aiGatewayVirtualModelTemplateType = PresentableType.create<{
  template: AiGatewayVirtualModelTemplate;
}>()('ai_gateway.virtual_model.template');

export let aiGatewayVirtualModelTestType = PresentableType.create<{
  result: AiGatewayResolved<typeof aiGatewayVirtualModelService.test>;
}>()('ai_gateway.virtual_model.test');

export let aiGatewayVirtualModelValidationType = PresentableType.create<{
  validation: {
    valid: boolean;
    errors: { path: string; message: string }[];
    warnings: {
      code: 'slug_shadows_model' | 'model_unavailable';
      message: string;
      path: string | null;
      model: string | null;
    }[];
  };
}>()('ai_gateway.virtual_model.validation');

export let aiGatewayVirtualModelReplayType = PresentableType.create<{
  replay: AiGatewayResolved<typeof aiGatewayVirtualModelService.replay>;
}>()('ai_gateway.virtual_model.replay');

export let aiGatewayVirtualModelInsightsType = PresentableType.create<{
  insights: AiGatewayResolved<typeof aiGatewayVirtualModelService.insights>;
}>()('ai_gateway.virtual_model.insights');

export let aiGatewayLabType = PresentableType.create<{
  lab: AiGatewayLab;
}>()('ai_gateway.lab');

export let aiGatewayProviderType = PresentableType.create<{
  provider: AiGatewayCatalogProvider;
}>()('ai_gateway.provider');

export let aiGatewayModelType = PresentableType.create<{
  model: AiGatewayModel;
}>()('ai_gateway.model');

export let aiGatewayModelOfferingType = PresentableType.create<{
  offering: AiGatewayModelOffering;
}>()('ai_gateway.model.offering');

export let aiGatewayModelResolutionType = PresentableType.create<{
  resolution: AiGatewayResolved<typeof aiGatewayCatalogService.resolveModel>;
}>()('ai_gateway.model.resolution');

export let aiGatewayRoutePreviewType = PresentableType.create<{
  preview: AiGatewayResolved<typeof aiGatewayRoutingService.preview>;
}>()('ai_gateway.route_preview');

export let aiGatewayInferenceLogType = PresentableType.create<{
  log: AiGatewayInferenceLog;
  consumer: AiGatewayConsumer | null;
  gatewayToken: AiGatewayTokenPreview | null;
}>()('ai_gateway.inference_log');

export let aiGatewayUsageTimelineType = PresentableType.create<{
  usage: AiGatewayResolved<typeof aiGatewayUsageService.timeline>;
}>()('ai_gateway.usage.timeline');

export let aiGatewayPlaygroundSessionType = PresentableType.create<{
  session: AiGatewayResolved<typeof aiGatewayPlaygroundService.createSession>;
}>()('ai_gateway.playground_session');

export let aiGatewayUsageBreakdownType = PresentableType.create<{
  breakdown: AiGatewayResolved<typeof aiGatewayUsageService.breakdown>;
}>()('ai_gateway.usage.breakdown');

export let aiGatewayExportType =
  PresentableType.create<AiGatewayExportWithFile>()('ai_gateway.export');

export let aiGatewayResponseCachePurgeType = PresentableType.create<{
  purge: { tokenId: string | null; purged: number };
}>()('ai_gateway.response_cache.purge');

export let aiGatewayGuardrailTestType = PresentableType.create<{
  test: AiGatewayGuardrailTest;
}>()('ai_gateway.guardrail_test');

export let aiGatewayLogDrainType = PresentableType.create<{
  logDrain: AiGatewayLogDrain;
  signingSecret?: string | null;
}>()('ai_gateway.log_drain');

export let integrationType = PresentableType.create<{
  integration: SubspaceIntegration;
}>()('integration');

export let integrationProviderType = PresentableType.create<{
  integrationProvider: SubspaceIntegrationProvider;
}>()('integration.provider');

export let integrationInstanceType = PresentableType.create<{
  integrationInstance: SubspaceIntegrationInstance;
}>()('integration.instance');

export let integrationSetupSessionType = PresentableType.create<{
  integrationSetupSession: SubspaceIntegrationSetupSession;
}>()('integration.setup_session');

export let integrationInstanceProviderType = PresentableType.create<{
  integrationInstanceProvider: SubspaceIntegrationInstanceProvider;
}>()('integration.instance.provider');

export let integrationInstanceGroupType = PresentableType.create<{
  integrationInstanceGroup: SubspaceIntegrationInstanceGroup;
}>()('integration.instance.group');

export let integrationInstanceGroupProviderType = PresentableType.create<{
  integrationInstanceGroupProvider: SubspaceIntegrationInstanceGroupProvider;
}>()('integration.instance.group.provider');

type RawSessionProvider = SubspacePrisma.SessionProviderGetPayload<{
  include: {
    provider: true;
    deployment: true;
    config: true;
    authConfig: true;
    session: true;
    fromTemplate: true;
    fromTemplateProvider: true;
  };
}>;

type RawSessionParticipant = SubspacePrisma.SessionParticipantGetPayload<{
  include: {
    provider: true;
    identityActor: true;
    identity: true;
    agentInstance: {
      include: {
        agent: { include: { actor: true } };
        agentClient: true;
        agentClientRegistration: true;
      };
    };
  };
}> & {
  consumerId?: string | null;
};

type RawSessionConnection = SubspacePrisma.SessionConnectionGetPayload<{
  include: {
    session: true;
    participant: {
      include: {
        provider: true;
        identityActor: true;
        identity: true;
        agentInstance: {
          include: {
            agent: { include: { actor: true } };
            agentClient: true;
            agentClientRegistration: true;
          };
        };
      };
    };
  };
}> & {
  participant: RawSessionParticipant | null;
};

type RawSessionError = SubspacePrisma.SessionErrorGetPayload<{
  include: {
    session: true;
    group: true;
    providerRun: true;
    connection: true;
    issue: true;
  };
}>;

type RawSessionErrorGroup = SubspacePrisma.SessionErrorGroupGetPayload<{
  include: {
    provider: true;
    firstOccurrence: true;
  };
}>;

type RawProviderRun = SubspacePrisma.ProviderRunGetPayload<{
  include: {
    session: true;
    sessionProvider: true;
    provider: true;
    connection: true;
  };
}>;

type RawSessionMessageBase = SubspacePrisma.SessionMessageGetPayload<{
  include: {
    session: true;
    sessionProvider: true;
    connection: true;
    providerRun: true;
  };
}>;

type RawToolCallBase = SubspacePrisma.ToolCallGetPayload<{
  include: {
    attachments: true;
    tool: {
      include: {
        provider: true;
        specification: {
          omit: {
            value: true;
          };
        };
      };
    };
  };
}>;

type RawSessionMessageWithoutBodies = SubspacePrisma.SessionMessageGetPayload<{
  omit: { input: true; output: true };
}>;

type RawSessionMessage = Omit<RawSessionMessageBase, 'input' | 'output'> &
  SessionMessageBodies & {
    senderParticipant: RawSessionParticipant;
    responderParticipant: RawSessionParticipant | null;
    toolCall: RawToolCallBase | null;
    error: RawSessionError | null;
    parentMessage: RawSessionMessageWithoutBodies | null;
    childMessages: RawSessionMessageWithoutBodies[];
  };

type RawToolCall = RawToolCallBase & {
  message: RawSessionMessage;
};

type RawSessionWarning = SessionWarning & {
  session: SubspacePrisma.SessionGetPayload<{}>;
  connection: SubspacePrisma.SessionConnectionGetPayload<{}> | null;
};

type RawSessionEvent = SubspacePrisma.SessionEventGetPayload<{
  include: { session: true };
}> & {
  connection: RawSessionConnection | null;
  providerRun: RawProviderRun | null;
  message: RawSessionMessage | null;
  error: RawSessionError | null;
  warning: RawSessionWarning | null;
};

type RawSession = SubspacePrisma.SessionGetPayload<{
  include: {
    identityActor: true;
    ownerActor: OwnerActorSelect;
    identity: true;
    providers: {
      include: {
        provider: true;
        deployment: true;
        config: true;
        authConfig: true;
        session: true;
        fromTemplate: true;
        fromTemplateProvider: true;
      };
    };
  };
}> & {
  clientSecret?: string | null;
};

type RawProviderInvocation = Awaited<
  ReturnType<typeof providerInvocationService.getProviderInvocation>
>;
type RawProviderRunLogs = Awaited<
  ReturnType<typeof providerRunLogsService.getProviderRunLogs>
>;

export let sessionProviderType = PresentableType.create<{
  sessionProvider: RawSessionProvider;
}>()('sessionProvider');

export let sessionParticipantType = PresentableType.create<{
  sessionParticipant: RawSessionParticipant;
}>()('sessionParticipant');

export let sessionWarningType = PresentableType.create<{
  sessionWarning: RawSessionWarning;
}>()('sessionWarning');

export let sessionErrorType = PresentableType.create<{
  sessionError: RawSessionError;
}>()('sessionError');

export let sessionErrorGroupType = PresentableType.create<{
  sessionErrorGroup: RawSessionErrorGroup;
}>()('sessionErrorGroup');

export let providerIssueType = PresentableType.create<{
  providerIssue: SubspacePrisma.ProviderIssueGetPayload<{
    include: {
      provider: true;
      protoGuardFilter: true;
      occurrencePeriods: true;
    };
  }>;
}>()('provider.issue');

export let providerRunType = PresentableType.create<{
  providerRun: RawProviderRun;
}>()('providerRun');

export let providerRunLogsType = PresentableType.create<{
  logs: RawProviderRunLogs;
}>()('providerRunLogs');

export let providerInvocationType = PresentableType.create<{
  providerInvocation: RawProviderInvocation;
  payloadLimitBytes?: number;
}>()('providerInvocation');

export let providerInvocationsType = PresentableType.create<{
  items: RawProviderInvocation[];
}>()('providerInvocations');

export let providerSessionType = PresentableType.create<{
  session: RawSession;
}>()('providerSession');

export let sessionMessageType = PresentableType.create<{
  sessionMessage: RawSessionMessage;
}>()('subspaceSessionMessage');

export let sessionConnectionType = PresentableType.create<{
  sessionConnection: RawSessionConnection;
}>()('subspaceSessionConnection');

export let sessionEventType = PresentableType.create<{
  sessionEvent: RawSessionEvent;
}>()('subspaceSessionEvent');

export let configSchemaType = PresentableType.create<{
  schema: RawProviderConfigSchema;
}>()('configSchema');

export let authImportSchemaType = PresentableType.create<{
  schema: RawProviderAuthSchema;
}>()('authImportSchema');

export let authConfigSchemaType = PresentableType.create<{
  schema: RawProviderAuthSchema;
}>()('authConfigSchema');

export let customProviderType = PresentableType.create<{
  customProvider: RawCustomProvider;
  tenant: SubspacePrisma.TenantGetPayload<{}>;
}>()('customProvider');

export let customProviderVersionType = PresentableType.create<{
  customProviderVersion: RawCustomProviderVersion;
}>()('customProviderVersion');

export let customProviderEnvType = PresentableType.create<{
  customProviderFrom:
    | NonNullable<RawCustomProviderVersion['payload']>['from']
    | RawCustomProvider['payload']['from']
    | null
    | undefined;
}>()('customProviderEnv');

export let customProviderDeploymentType = PresentableType.create<{
  customProviderDeployment: RawCustomProviderDeployment;
}>()('customProviderDeployment');

export let customProviderDeploymentLogsType = PresentableType.create<{
  logs: RawCustomProviderDeploymentLogs;
}>()('customProviderDeploymentLogs');

export let customProviderCommitType = PresentableType.create<{
  customProviderCommit: RawCustomProviderCommit;
}>()('customProviderCommit');

export let customProviderEnvironmentType = PresentableType.create<{
  customProviderEnvironment: RawCustomProviderEnvironment;
}>()('customProviderEnvironment');

export let bucketEditorTokenType = PresentableType.create<{
  token: {
    id: string;
    url: string;
    expiresAt: Date;
  };
}>()('bucketEditorToken');

export let bucketType = PresentableType.create<{
  bucket: RawCodeBucket;
}>()('bucket');

export let actorPreviewType = PresentableType.create<{
  actor: SubspacePrisma.TenantActorGetPayload<{}>;
}>()('actorPreview');

export let scmPushType = PresentableType.create<{
  scmPush: SubspacePrisma.ScmRepoPushGetPayload<{
    include: {
      repo: true;
    };
  }>;
}>()('scmPush');

export let providerOAuthSetupType = PresentableType.create<{
  providerOAuthSetup: RawProviderOAuthSetup;
}>()('providerOAuthSetup');

export let toolCallType = PresentableType.create<{
  toolCall: RawToolCall;
}>()('toolCall');

export type ScmConnection = Awaited<
  ReturnType<typeof scmConnectionService.getScmConnectionById>
>;
export type ScmConnectionSetupSession = Awaited<
  ReturnType<typeof scmConnectionSetupSessionService.createScmConnectionSetupSession>
>;
export type ScmProvider = Awaited<ReturnType<typeof scmProviderService.getScmProviderById>>;
export type ScmProviderSetupSession = Awaited<
  ReturnType<typeof scmProviderSetupSessionService.createScmProviderSetupSession>
>;
export type ScmRepositoryPreviews = Awaited<
  ReturnType<typeof scmRepositoryService.listScmRepositoryPreviews>
>;
export type ScmAccountPreview = Awaited<
  ReturnType<typeof scmRepositoryService.listScmAccountPreviews>
>['accounts'][number];
export type Publisher = Awaited<ReturnType<typeof publisherService.getPublisherById>>;

export let scmConnectionType = PresentableType.create<{
  scmConnection: ScmConnection;
}>()('scmConnection');

export let scmConnectionSetupType = PresentableType.create<{
  scmConnectionSetup: ScmConnectionSetupSession;
}>()('scmConnectionSetup');

export let scmProviderType = PresentableType.create<{
  scmProvider: ScmProvider;
}>()('scmProvider');

export let scmProviderSetupType = PresentableType.create<{
  scmProviderSetup: ScmProviderSetupSession;
}>()('scmProviderSetup');

export let scmRepoType = PresentableType.create<{
  scmRepo: RawScmRepo;
}>()('scmRepo');

export type ScmRepo = RawScmRepo;

export let scmRepoPreviewType = PresentableType.create<{
  repoPreviews: ScmRepositoryPreviews;
}>()('scmRepoPreview');

export let scmAccountPreviewType = PresentableType.create<{
  accountPreviews: ScmAccountPreview[];
}>()('scmAccountPreview');

export let callbackType = PresentableType.create<{
  callback: CallbackWithRelations;
}>()('callback');

export let callbackTriggerSelectionOptionType = PresentableType.create<{
  triggerSelectionOption: TriggerSelectionOption;
}>()('callback.trigger_selection_option');

export let callbackInstanceType = PresentableType.create<{
  callbackInstance: CallbackInstanceWithRelations;
}>()('callback_instance');

export let webhookRegistrationType = PresentableType.create<{
  webhookRegistration: WebhookRegistrationWithRelations;
}>()('webhook_registration');

export let incomingWebhookType = PresentableType.create<{
  incomingWebhook: WebhookEvent;
}>()('incoming_webhook');

export let callbackEventType = PresentableType.create<{
  callbackEvent: CallbackEventWithRelations;
  details?: CallbackEventDetails | null;
}>()('callback_event');

type RawChatWorkspace = ChatWorkspace & {
  chat: Chat;
};

// Structurally identical to the chat module's `HydratedChatMessageAttachment`, declared here rather
// than imported so the chat module can depend on the presenters instead of the other way around.
type RawChatMessageAttachment = ChatMessageAttachment & {
  file: File | null;
  uploadedFile: File | null;
};

type RawChatChannel = ChatChannel & {
  chat: Chat;
  workspace: ChatWorkspace | null;
  recipient: ChatAuthor | null;
};

type RawChatThread = ChatThread & {
  chat: Chat;
  channel: ChatChannel;
};

type RawChatAuthor = ChatAuthor & {
  chat: Chat;
};

type RawChatMessage = ChatMessage & {
  chat: Chat;
  channel: ChatChannel;
  thread: ChatThread | null;
  author: ChatAuthor | null;
  attachments: RawChatMessageAttachment[];
};

type RawChatEvent = ChatEvent & {
  chatConnection: ChatConnection;
  chat: Chat | null;
  channel: ChatChannel | null;
  thread: ChatThread | null;
  message: ChatMessage | null;
  author: ChatAuthor | null;
};

// The chat module depends on the presenters, so these relation shapes are declared structurally
// here rather than imported from `@metorial-subspace/module-chat`.
type RawChatBackingIntegrationProvider = SubspacePrisma.IntegrationProviderGetPayload<{
  include: {
    provider: {
      include: {
        defaultVariant: {
          include: {
            currentVersion: {
              include: {
                specification: { include: { providerTriggerGroups: true } };
              };
            };
          };
        };
      };
    };
    currentVersion: { include: typeof integrationProviderVersionInclude };
  };
}>;

type RawChatBackingIntegrationInstanceProvider =
  SubspacePrisma.IntegrationInstanceProviderGetPayload<{
    include: {
      currentVersion: { include: typeof integrationInstanceProviderVersionInclude };
    };
  }>;

type RawChatConnectionProvider = ChatConnectionProvider & {
  adapterIntegrationProvider: {
    integrationProvider: RawChatBackingIntegrationProvider;
  };
};

type RawChatConnection = ChatConnection & {
  providers: RawChatConnectionProvider[];
};

type RawChatInstance = ChatInstance & {
  chatConnection: ChatConnection;
  providers: (ChatInstanceProvider & { author: ChatAuthor | null })[];
};

type RawChatInstanceProvider = ChatInstanceProvider & {
  chatInstance: ChatInstance;
  chatConnectionProvider: ChatConnectionProvider;
  author: ChatAuthor | null;
  adapterIntegrationInstanceProvider: {
    integrationProvider: RawChatBackingIntegrationProvider;
    integrationInstanceProvider: RawChatBackingIntegrationInstanceProvider;
  };
};

type RawChat = Chat & {
  chatConnection: ChatConnection;
  chatInstance: ChatInstance;
  chatInstanceProvider: ChatInstanceProvider;
  provider: ChatProvider;
  workspace: ChatWorkspace | null;
};

export let chatWorkspaceType = PresentableType.create<{
  chatWorkspace: RawChatWorkspace;
}>()('chat_workspace');

export let chatChannelType = PresentableType.create<{
  chatChannel: RawChatChannel;
}>()('chat_channel');

export let chatThreadType = PresentableType.create<{
  chatThread: RawChatThread;
}>()('chat_thread');

export let chatAuthorType = PresentableType.create<{
  chatAuthor: RawChatAuthor;
}>()('chat_author');

export let chatMessageAttachmentType = PresentableType.create<{
  chatMessageAttachment: RawChatMessageAttachment;
}>()('chat_message_attachment');

export let chatMessageType = PresentableType.create<{
  chatMessage: RawChatMessage;
}>()('chat_message');

export let chatEventType = PresentableType.create<{
  chatEvent: RawChatEvent;
  payload?: PrismaJson.ChatEventPayload | null;
}>()('chat_event');

export let chatType = PresentableType.create<{
  chat: RawChat;
}>()('chat');

export let chatConnectionType = PresentableType.create<{
  chatConnection: RawChatConnection;
}>()('chat_connection');

export let chatConnectionProviderType = PresentableType.create<{
  chatConnectionProvider: RawChatConnectionProvider;
}>()('chat_connection_provider');

export let chatInstanceType = PresentableType.create<{
  chatInstance: RawChatInstance;
}>()('chat_instance');

export let chatInstanceProviderType = PresentableType.create<{
  chatInstanceProvider: RawChatInstanceProvider;
}>()('chat_instance_provider');

export let chatTypingIndicatorType = PresentableType.create<{
  started: boolean;
}>()('chat_typing_indicator');

export let chatCommandResponseType = PresentableType.create<{
  chatMessage: RawChatMessage | null;
}>()('chat_command_response');

export let chatReactionListType = PresentableType.create<{
  reactions: ReactionCount[];
}>()('chat_reaction_list');

// The authenticated user's `author` is a persisted `RawChatAuthor` once a workspace could be
// resolved for it, and an unpersisted provider-shaped author (no id, no chat) otherwise.
type RawChatAuthenticatedUserAuthor =
  | RawChatAuthor
  | {
      userId: string;
      userName: string;
      fullName: string;
      type: string;
      role?: string;
      providerType?: string;
      email?: string;
      imageUrl?: string;
      isMe: boolean;
    };

export let chatAuthenticatedUserType = PresentableType.create<{
  author: RawChatAuthenticatedUserAuthor;
  workspace: ChatWorkspace | null;
}>()('chat_authenticated_user');

type RawSecurityReview = SubspacePrisma.SecurityReviewGetPayload<{
  include: { provider: true; providerVersion: true };
}>;

type RawSecurityReviewRevision = SubspacePrisma.SecurityReviewRevisionGetPayload<{
  include: { findings: true };
}>;

export let providerSecurityReviewType = PresentableType.create<{
  review: RawSecurityReview;
  current: RawSecurityReviewRevision | null;
  inProgress: RawSecurityReviewRevision | null;
  usage?: {
    status:
      'disabled' | 'waiting_for_review' | 'not_enough_data' | 'pending' | 'running' | 'ready';
    review: RawSecurityReview | null;
    current: RawSecurityReviewRevision | null;
    inProgress: RawSecurityReviewRevision | null;
    canRun: boolean;
  };
}>()('provider.security_review');

export let providerSecurityReviewRevisionType = PresentableType.create<{
  review: RawSecurityReview;
  revision: RawSecurityReviewRevision;
}>()('provider.security_review.revision');

export let skillSecurityReviewType = PresentableType.create<{
  review: RawSecurityReview;
  current: RawSecurityReviewRevision | null;
  inProgress: RawSecurityReviewRevision | null;
  verdict: 'pass' | 'warn' | 'fail' | 'pending' | 'unavailable' | 'dismissed';
}>()('skill.security_review');

export let skillSecurityReviewRevisionType = PresentableType.create<{
  review: RawSecurityReview;
  revision: RawSecurityReviewRevision;
}>()('skill.security_review.revision');

export let telemetryExportDestinationType = PresentableType.create<{
  destination: TelemetryExportDestination;
  organization: Organization;
}>()('organization.telemetry_export.destination');

export let telemetryExportDestinationTestType = PresentableType.create<{
  destination: Pick<TelemetryExportDestination, 'id'>;
  result: {
    success: boolean;
    error?: { code: string; message: string; httpStatusCode: number | null } | null;
  };
}>()('organization.telemetry_export.destination_test');

export let telemetryExportSourceType = PresentableType.create<{
  source: TelemetryExportSource;
  organization: Organization;
}>()('organization.telemetry_export.source');

export let telemetryExportEventType = PresentableType.create<{
  event: TelemetryExportEvent;
  destination: Pick<TelemetryExportDestination, 'id'>;
}>()('organization.telemetry_export.event');
