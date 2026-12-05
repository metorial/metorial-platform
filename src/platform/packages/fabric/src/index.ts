import { FabricEvents } from './types';

export type {
  AgentTrackingInstanceSettingsValues,
  AgentTrackingOrganizationSettingsValues,
  AgentTrackingProjectSettingsValues,
  AgentTrackingSettingsInput,
  AgentTrackingSettingsValues,
  AgentTrackingViewInput,
  AuditAgentTrackingIngestSource,
  AuditAgentTrackingView,
  AuditAiGatewayAlertRecipient,
  AuditAiGatewayConfig,
  AuditAiGatewayLimit,
  AuditAiGatewayRuleset,
  AuditAiGatewayRulesetAssignment,
  AuditAiGatewayModelAccessPolicy,
  AuditAiGatewayModelAccessRule,
  AuditAiGatewayLimitAlert,
  AuditAiGatewayInferenceLog,
  AuditAiGatewayLogDrain,
  AuditAiGatewayProviderConnection,
  AuditAiGatewayToken,
  AuditAiGatewayVirtualModel,
  AuditConsumerAccess,
  AuditConsumerAccessListing,
  AuditConsumerAccessRequest,
  AuditConsumerAccessTarget,
  AuditConsumerProfile,
  AuditConsumerProviderDeployment,
  AuditConsumerSession,
  AuditConsumerSurface,
  AuditConsumerSurfaceProviderGroup,
  AuditDocument,
  AuditDocumentCommentEventDocument,
  AuditFile,
  AuditInstanceConsumer,
  AuditMagicMcpEndpoint,
  AuditMagicMcpGroup,
  AuditMagicMcpToken,
  AuditPortal,
  AuditSandboxDisk,
  AuditSandboxImage,
  AuditSandboxImageBuild,
  AuditSandboxMachine,
  AuditSkillGroup,
  AuditSkillMergeRequest,
  AuditSkillSecurityReview,
  AuditSkillTemplate,
  AuditStore,
  AuditSubspaceAgent,
  AuditSubspaceAgentClient,
  AuditSubspaceCodeBucketFile,
  AuditSubspaceCustomProvider,
  AuditSubspaceCustomProviderCommit,
  AuditSubspaceCustomProviderVersion,
  AuditSubspaceFirewall,
  AuditSubspaceIntegrationFirewallAssignment,
  AuditSubspaceIdentity,
  AuditSubspaceIdentityActor,
  AuditSubspaceIdentityCredential,
  AuditSubspaceIdentityDelegation,
  AuditSubspaceIdentityDelegationConfig,
  AuditSubspaceIntegration,
  AuditSubspaceIntegrationInstance,
  AuditSubspaceIntegrationInstanceGroup,
  AuditSubspaceIntegrationInstanceProvider,
  AuditSubspaceCallback,
  AuditSubspaceIntegrationProvider,
  AuditSubspaceIntegrationSetupSession,
  AuditSubspaceNetworkPolicy,
  AuditSubspaceProtoGuardAlert,
  AuditSubspaceProtoGuardAlertMatch,
  AuditSubspaceProtoGuardAlertThreshold,
  AuditSubspaceProtoGuardFilterDefinition,
  AuditSubspaceProtoGuardFilterSetting,
  AuditSubspaceProtoGuardSuppression,
  AuditSubspaceProtoGuardTenantSetting,
  AuditSubspaceProviderAuthConfig,
  AuditSubspaceProviderAuthCredentials,
  AuditSubspaceProviderAuthExport,
  AuditSubspaceProviderAuthImport,
  AuditSubspaceProviderConfig,
  AuditSubspaceProviderConfigVault,
  AuditSubspaceProviderDeployment,
  AuditSubspaceProviderSetupSession,
  AuditSubspaceProviderSetupSessionEmail,
  AuditSubspacePublicMcpServer,
  AuditSubspacePublicMcpServerGrant,
  AuditSubspaceScmRepo,
  AuditSubspaceSession,
  AuditSubspaceSessionProvider,
  AuditSubspaceSessionTemplate,
  AuditSubspaceSessionTemplateProvider,
  AuditSubspaceWebhookRegistration,
  AuditTelemetryExportDestination,
  AuditTelemetryExportSource,
  FabricBillingAccount,
  FabricBillingPlan,
  FabricEvents,
  FabricOrganizationSubscription,
  FabricUserTenant,
  FileFabricOwner,
  KeyProviderEventBase,
  KeyProviderEventKeyProvider,
  KeyProviderEventValidation,
  MagicMcpServerMembershipFabricChange,
  ProviderEventBase,
  SandboxMachineExecOutcome,
  SecurityReviewRunEvent,
  SkillStoreFabricOwner,
  StoreItemFabricOperation
} from './types';

let listeners = new Map<string, Set<(data: any) => void | Promise<void>>>();

export let Fabric = {
  fire: async <K extends keyof FabricEvents>(
    event: K,
    data: FabricEvents[K] extends void | never | undefined
      ? never | undefined
      : FabricEvents[K]
  ) => {
    let listenerSet = listeners.get(event);
    if (!listenerSet) return;

    await Promise.all(Array.from(listenerSet).map(l => l(data)));
  },

  listen: <K extends keyof FabricEvents>(
    event: K,
    callback: (data: FabricEvents[K]) => void | Promise<void>
  ) => {
    let listenerSet = listeners.get(event);
    if (!listenerSet) {
      listenerSet = new Set();
      listeners.set(event, listenerSet);
    }

    listenerSet.add(callback);

    return () => {
      listenerSet?.delete(callback);
      if (listenerSet.size === 0) {
        listeners.delete(event);
      }
    };
  }
};
