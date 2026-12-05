import { declarePresenter } from '@metorial/presenter';
import {
  consumerConsumerDevicePresenter,
  consumerMagicMcpEndpointPresenter,
  consumerMagicMcpServerPresenter,
  consumerMagicMcpSessionPresenter,
  consumerMagicMcpTokenPresenter,
  dashboardApiKeyPresenter,
  dashboardAuditLogStreamPresenter,
  dashboardConfigPresenter,
  dashboardDocumentPresenter,
  dashboardProviderAuthConfigPresenter,
  dashboardPublicMcpServerClientPresenter,
  dashboardPublicMcpServerGrantPresenter,
  dashboardPublicMcpServerPresenter,
  dashboardPublicMcpServerSlugAvailabilityPresenter,
  dashboardSetupSessionEmailPresenter,
  dashboardSetupSessionPresenter,
  dashboardChatConnectionPresenter,
  dashboardChatConnectionProviderPresenter,
  dashboardChatEventListPresenter,
  dashboardChatEventPresenter,
  dashboardConsumerGroupPresenter,
  dashboardConsumerPresenter,
  dashboardConsumerProfilePresenter,
  dashboardCustomProviderDeploymentPresenter,
  dashboardCustomProviderPresenter,
  dashboardFilePresenter,
  dashboardIdentityActorPresenter,
  dashboardIncomingWebhookPresenter,
  dashboardIntegrationInstanceGroupPresenter,
  dashboardIntegrationInstanceGroupProviderPresenter,
  dashboardIntegrationInstancePresenter,
  dashboardIntegrationInstanceProviderPresenter,
  dashboardIntegrationPresenter,
  dashboardIntegrationProviderPresenter,
  dashboardIntegrationSetupSessionPresenter,
  dashboardMagicMcpServerPresenter,
  dashboardMagicMcpServerProviderPresenter,
  dashboardPortalPresenter,
  dashboardProviderListingPresenter,
  dashboardProviderPresenter,
  dashboardSkillMarketplacePluginPresenter,
  dashboardSkillMarketplacePresenter,
  dashboardSkillParticipantPresenter,
  dashboardSkillPluginPresenter,
  v1AccessPolicyPresenter,
  v1AccessPolicyVersionPresenter,
  v1AccessRolePresenter,
  v1AccessRoleVersionPresenter,
  v1AgentInstancePresenter,
  v1AgentPresenter,
  v1AgentTrackingCoveragePresenter,
  v1AgentTrackingFilterValuesPresenter,
  v1AgentTrackingIngestSourcePresenter,
  v1AgentTrackingMcpServerUsagePresenter,
  v1AgentTrackingMemberInsightsPresenter,
  v1AgentTrackingProviderCallsPresenter,
  v1AgentTrackingMemberPresenter,
  v1AgentTrackingSessionDetailPresenter,
  v1AgentTrackingSessionPresenter,
  v1AgentTrackingSessionToolCallsPresenter,
  v1AgentTrackingToolCallSessionPresenter,
  v1AgentTrackingInstanceSettingsPresenter,
  v1AgentTrackingOrganizationSettingsPresenter,
  v1AgentTrackingProjectSettingsPresenter,
  v1AgentTrackingSetupStatusPresenter,
  v1AgentTrackingSkillUsagePresenter,
  v1AgentTrackingSpendBreakdownPresenter,
  v1AgentTrackingSpendReportPresenter,
  v1AgentTrackingSpendTimelinePresenter,
  v1AgentTrackingViewPresenter,
  v1ApiKeyPresenter,
  v1AssistantConversationPresenter,
  v1AssistantMessagePresenter,
  v1AssistantPresenter,
  v1AuditLogPresenter,
  v1AuditLogStreamEventPresenter,
  v1AuditLogStreamPresenter,
  v1BootPresenter,
  v1BucketEditorTokenPresenter,
  v1ChatAuthenticatedUserPresenter,
  v1ChatAuthorPresenter,
  v1ChatChannelPresenter,
  v1ChatCommandResponsePresenter,
  v1ChatConnectionPresenter,
  v1ChatConnectionProviderPresenter,
  v1ChatEventListPresenter,
  v1ChatEventPresenter,
  v1ChatInstancePresenter,
  v1ChatInstanceProviderPresenter,
  v1ChatMessageAttachmentPresenter,
  v1ChatMessagePresenter,
  v1ChatPresenter,
  v1ChatReactionListPresenter,
  v1ChatThreadPresenter,
  v1ChatTypingIndicatorPresenter,
  v1ChatWorkspacePresenter,
  v1CliDevicePresenter,
  v1ConfigPresenter,
  v1ConsumerAccessListingPresenter,
  v1ConsumerAccessPresenter,
  v1ConsumerAccessRequestPresenter,
  v1ConsumerActivityAgentPresenter,
  v1ConsumerActivitySessionConnectionPresenter,
  v1ConsumerAndProfilePresenter,
  v1AiToolDetectionPresenter,
  v1AiToolPresenter,
  v1ConsumerDeviceDetectionCatalogPresenter,
  v1ConsumerDeviceDetectionReportPresenter,
  v1ConsumerDevicePresenter,
  v1ConsumerDeviceSettingsPresenter,
  v1ConsumerDeviceTelemetryTokenPresenter,
  v1ConsumerGroupPresenter,
  v1ConsumerInvitePresenter,
  v1ConsumerOAuthAuthorizationPresenter,
  v1ConsumerOAuthTestAuthorizationPresenter,
  v1ConsumerPresenter,
  v1ConsumerProfilePresenter,
  v1ConsumerProviderPresenter,
  v1ConsumerSessionPresenter,
  v1ConsumerSurfacePresenter,
  v1ConsumerSurfaceProviderGroupPresenter,
  v1CustomProviderCommitPresenter,
  v1CustomProviderDeploymentLogsPresenter,
  v1CustomProviderDeploymentPresenter,
  v1CustomProviderEnvPresenter,
  v1CustomProviderEnvironmentPresenter,
  // Custom Provider presenters
  v1CustomProviderPresenter,
  v1CustomProviderVersionPresenter,
  v1DocumentCommentPresenter,
  v1DocumentCommentThreadPresenter,
  v1DocumentEditTokenPresenter,
  v1DocumentParticipantPresenter,
  v1DocumentPermissionsPresenter,
  v1DocumentPresenter,
  v1DocumentVersionPresenter,
  v1IntegrationEnclavePresenter,
  v1EventDeliveryAttemptPresenter,
  v1EventDeliveryPresenter,
  v1EventDestinationListenerPresenter,
  v1EventDestinationPresenter,
  v1SystemEventListPresenter,
  v1SystemEventPresenter,
  v1FileLinkPresenter,
  v1FilePresenter,
  v1IntegrationFirewallAssignmentPresenter,
  v1FirewallPresenter,
  v1FlagsPresenter,
  v1IdentityActorPresenter,
  v1IdentityCredentialPresenter,
  v1IdentityDelegationConfigPresenter,
  v1IdentityDelegationPresenter,
  v1IdentityDelegationRequestPresenter,
  v1IdentityPresenter,
  v1IncomingWebhookPresenter,
  v1InstanceListPresenter,
  v1InstancePresenter,
  v1IntegrationInstanceGroupPresenter,
  v1IntegrationInstanceGroupProviderPresenter,
  v1IntegrationInstancePresenter,
  v1IntegrationInstanceProviderPresenter,
  v1IntegrationPresenter,
  v1IntegrationProviderPresenter,
  v1IntegrationSetupSessionPresenter,
  v1KeyProviderErrorPresenter,
  v1KeyProviderPresenter,
  v1KeyProviderSetupInfoPresenter,
  v1KeyProviderValidationPresenter,
  v1MachineAccessPresenter,
  v1MagicMcpEndpointPresenter,
  v1MagicMcpGroupPresenter,
  v1MagicMcpServerPresenter,
  v1MagicMcpServerProviderPresenter,
  v1MagicMcpSessionPresenter,
  v1MagicMcpTokenPresenter,
  v1MonitorAlertPresenter,
  v1MonitorPresenter,
  v1NamespacePresenter,
  v1NamespacePropertyPresenter,
  v1IntegrationInternetGatewayNetworkLogsPresenter,
  dashboardNetworkPolicyPresenter,
  v1NetworkPolicyPresenter,
  v1NetworkPolicyRulePresenter,
  v1IntegrationInternetGatewayPresenter,
  v1OAuthApplicationClientSecretPresenter,
  v1OAuthApplicationPresenter,
  v1OAuthAuthorizationLogPresenter,
  v1OAuthAuthorizationPresenter,
  v1OAuthAuthorizationRequestConsumerTargetPresenter,
  v1OAuthAuthorizationRequestPresenter,
  v1OAuthInstallationPresenter,
  v1OAuthScopePermissionsPresenter,
  v1OrganizationActorPresenter,
  v1OrganizationAuditLogRetentionPresenter,
  v1OrganizationConfigPresenter,
  v1OrganizationInvitePresenter,
  v1OrganizationLayoutPresenter,
  v1OrganizationMemberPresenter,
  v1OrganizationPresenter,
  v1OrganizationScopesPresenter,
  v1OutpostAccessPresenter,
  v1OutpostCredentialPresenter,
  v1OutpostPresenter,
  v1PortalOAuthAuthorizationPresenter,
  v1PortalOAuthClientPresenter,
  v1PortalPresenter,
  v1ProfilePresenter,
  v1ProjectAiAnalysisConfigurationPresenter,
  v1ProjectAuthConfigConfigurationPresenter,
  v1ProjectBrandPresenter,
  v1ProjectDataRetentionConfigurationPresenter,
  v1ProjectResourceOwnershipConfigurationPresenter,
  v1ProjectIntegrationNamingConfigurationPresenter,
  v1ProjectPresenter,
  v1ProjectReducedSubprocessorsConfigurationPresenter,
  v1ProjectRetentionPresenter,
  v1ProjectSessionlessMcpConfigurationPresenter,
  v1ProjectSkillSyncConfigurationPresenter,
  v1ProjectToolCallingConfigurationPresenter,
  v1ProjectWorkforceConfigurationPresenter,
  v1ProtoGuardAlertPresenter,
  v1ProtoGuardConfigPresenter,
  v1ProtoGuardSuppressionPresenter,
  v1ProviderAuthConfigErrorGroupPresenter,
  v1ProviderAuthConfigErrorPresenter,
  v1ProviderAuthConfigEventPresenter,
  v1ProviderAuthConfigPresenter,
  v1ProviderAuthConfigSchemaPresenter,
  v1ProviderAuthCredentialsPresenter,
  v1ProviderAuthExportPresenter,
  v1ProviderAuthImportPresenter,
  v1ProviderAuthImportSchemaPresenter,
  v1ProviderAuthMethodPresenter,
  v1ProviderConfigPreviewPresenter,
  v1ProviderConfigSchemaPresenter,
  v1ProviderConfigVaultPresenter,
  v1ProviderDeploymentPresenter,
  v1ProviderDeploymentPreviewPresenter,
  v1ProviderInvocationPresenter,
  v1ProviderInvocationsPresenter,
  v1ProviderListingCategoryPresenter,
  v1ProviderListingCollectionPresenter,
  v1ProviderListingGroupPresenter,
  v1ProviderListingPresenter,
  v1ProviderPresenter,
  v1ProviderRunLogsPresenter,
  v1ProviderRunPresenter,
  v1ProviderSpecificationChangeNotificationPresenter,
  v1ProviderSpecificationPresenter,
  v1ProviderTemplatePresenter,
  dashboardProviderToolCallPresenter,
  v1ProviderToolCallPresenter,
  v1ProviderToolPresenter,
  v1ProviderToolsPresenter,
  v1ProviderTriggerPresenter,
  v1ProviderTypePresenter,
  v1ProviderSecurityReviewPresenter,
  v1ProviderSecurityReviewRevisionPresenter,
  v1ProviderVersionPresenter,
  v1PublisherPresenter,
  v1ResourceCountsPresenter,
  v1OwnershipAccessPresenter,
  v1SandboxPresenter,
  v1SandboxRegionPresenter,
  v1SandboxSpecPresenter,
  v1SandboxMachinePresenter,
  v1SandboxMachineInstancePresenter,
  v1SandboxMachineOperationPresenter,
  v1SandboxMachineEventPresenter,
  v1SandboxMachineErrorPresenter,
  v1SandboxMachineUsagePresenter,
  v1SandboxMachineUsageTimelinePresenter,
  v1SandboxMachineUsageSummaryPresenter,
  v1SandboxMachineAccessPresenter,
  v1SandboxMachineExecResultPresenter,
  v1SandboxDiskPresenter,
  v1SandboxDiskMountPresenter,
  v1SandboxDiskResizePresenter,
  v1SandboxImagePresenter,
  v1SandboxImageVersionPresenter,
  v1SandboxImageBuildPresenter,
  v1SandboxLogLinesPresenter,
  v1ScmAccountPreviewPresenter,
  v1ScmConnectionPresenter,
  v1ScmConnectionSetupPresenter,
  v1ScmProviderPresenter,
  v1ScmProviderSetupPresenter,
  v1ScmRepoPresenter,
  v1ScmRepoPreviewPresenter,
  v1SecretPresenter,
  v1ServiceAccountCredentialPresenter,
  v1ServiceAccountPresenter,
  v1SessionConnectionPresenter,
  v1ProviderIssuePresenter,
  v1SessionErrorGroupPresenter,
  v1SessionErrorPresenter,
  v1SessionParticipantPresenter,
  v1SessionPresenter,
  v1SessionProviderPresenter,
  v1SessionTemplatePresenter,
  v1SessionTemplateProviderPresenter,
  v1SetupSessionEmailPresenter,
  v1SetupSessionPresenter,
  v1SkillAgentPresenter,
  v1SkillContentPreviewPresenter,
  v1SkillFileChangePresenter,
  v1SkillFileContentPresenter,
  v1SkillFilePresenter,
  v1SkillMcpAvailabilityPresenter,
  v1SkillConfigurationPresenter,
  v1SkillExportPresenter,
  v1SkillForkSyncPresenter,
  v1SkillGroupItemPresenter,
  v1SkillGroupPresenter,
  v1SkillImportPresenter,
  v1SkillItemPresenter,
  v1SkillMarketplacePluginPresenter,
  v1SkillMarketplacePresenter,
  v1SkillMarketplaceRepositoryPresenter,
  v1SkillMergePlanPresenter,
  v1SkillMergeRequestCommentPresenter,
  v1SkillMergeRequestEventPresenter,
  v1SkillMergeRequestItemPresenter,
  v1SkillMergeRequestPresenter,
  v1SkillAccessPresenter,
  v1SkillParticipantPresenter,
  v1SkillPluginPresenter,
  v1SkillPluginRepositoryPresenter,
  v1SkillPluginSkillGroupMatchPresenter,
  v1SkillPluginSkillPresenter,
  v1SkillSecurityReviewPresenter,
  v1SkillSecurityReviewRevisionPresenter,
  v1SkillPresenter,
  v1SkillSyncPresenter,
  v1SkillSyncRepositoryChecksPresenter,
  v1SkillTemplateItemPresenter,
  v1SkillTemplatePresenter,
  v1SkillVersionPresenter,
  v1SkillVersionSnapshotPresenter,
  v1StoreItemListPresenter,
  v1StoreItemPresenter,
  v1StoreParticipantPresenter,
  v1StorePermissionsPresenter,
  v1StorePresenter,
  dashboardSubspaceSessionEventPresenter,
  v1SubspaceSessionEventPresenter,
  dashboardSubspaceSessionMessagePresenter,
  v1SubspaceSessionMessagePresenter,
  v1TeamPresenter,
  dashboardCallbackInstancePresenter,
  dashboardCallbackPresenter,
  v1CallbackEventListPresenter,
  v1CallbackEventPresenter,
  v1CallbackInstancePresenter,
  v1CallbackTriggerSelectionOptionPresenter,
  v1CallbackPresenter,
  v1WebhookRegistrationPresenter,
  v1TokenPresenter,
  v1UsagePresenter,
  v1InstanceUsageSummaryPresenter,
  v1InstanceUsageTimelinePresenter,
  v1UserPresenter,
  v1WebhookEventPresenter
} from './implementation';
import {
  v1AiGatewayConfigPresenter,
  v1AiGatewayExportPresenter,
  v1AiGatewayInferenceLogPresenter,
  v1AiGatewayLabPresenter,
  v1AiGatewayLogDrainPresenter,
  v1AiGatewayModelOfferingPresenter,
  v1AiGatewayModelPresenter,
  v1AiGatewayModelResolutionPresenter,
  v1AiGatewayProviderConnectionPresenter,
  v1AiGatewayProviderPresenter,
  v1AiGatewayResponseCachePurgePresenter,
  v1AiGatewayGuardrailTestPresenter,
  v1AiGatewayRoutePreviewPresenter,
  v1AiGatewayRulesetAssignmentPresenter,
  v1AiGatewayRulesetPresenter,
  v1AiGatewayEffectiveRulesPresenter,
  v1AiGatewayAlertRecipientPresenter,
  v1AiGatewayLimitAlertPresenter,
  v1AiGatewayLimitAlertTriggerPresenter,
  v1AiGatewayLimitPresenter,
  v1AiGatewayModelAccessEvaluationPresenter,
  v1AiGatewayModelAccessPolicyPresenter,
  v1AiGatewayModelAccessRuleBatchPresenter,
  v1AiGatewayModelAccessRulePresenter,
  v1AiGatewayModelAccessRuleDeletionPresenter,
  v1AiGatewayModelAccessTargetSearchPresenter,
  v1AiGatewayPlaygroundSessionPresenter,
  v1AiGatewayTokenPresenter,
  v1AiGatewayUsageBreakdownPresenter,
  v1AiGatewayUsageTimelinePresenter,
  v1AiGatewayVirtualModelInsightsPresenter,
  v1AiGatewayVirtualModelPresenter,
  v1AiGatewayVirtualModelReplayPresenter,
  v1AiGatewayVirtualModelTemplatePresenter,
  v1AiGatewayVirtualModelTestPresenter,
  v1AiGatewayVirtualModelValidationPresenter,
  v1AiGatewayVirtualModelVersionPresenter
} from './implementation/aiGateway';
import {
  v1TelemetryExportDestinationPresenter,
  v1TelemetryExportDestinationTestPresenter,
  v1TelemetryExportEventPresenter,
  v1TelemetryExportSourcePresenter
} from './implementation/telemetryExport';
import {
  aiGatewayConfigType,
  aiGatewayExportType,
  aiGatewayResponseCachePurgeType,
  aiGatewayGuardrailTestType,
  aiGatewayInferenceLogType,
  aiGatewayLabType,
  aiGatewayLogDrainType,
  aiGatewayModelOfferingType,
  aiGatewayModelResolutionType,
  aiGatewayModelType,
  aiGatewayProviderConnectionType,
  aiGatewayProviderType,
  aiGatewayRoutePreviewType,
  aiGatewayAlertRecipientType,
  aiGatewayLimitAlertTriggerType,
  aiGatewayLimitAlertType,
  aiGatewayLimitType,
  aiGatewayRulesetType,
  aiGatewayRulesetAssignmentType,
  aiGatewayEffectiveRulesType,
  aiGatewayModelAccessEvaluationType,
  aiGatewayModelAccessPolicyType,
  aiGatewayModelAccessRuleBatchType,
  aiGatewayModelAccessRuleType,
  aiGatewayModelAccessRuleDeletionType,
  aiGatewayModelAccessTargetSearchType,
  aiGatewayPlaygroundSessionType,
  aiGatewayTokenType,
  aiGatewayUsageBreakdownType,
  aiGatewayUsageTimelineType,
  aiGatewayVirtualModelInsightsType,
  aiGatewayVirtualModelReplayType,
  aiGatewayVirtualModelTemplateType,
  aiGatewayVirtualModelTestType,
  aiGatewayVirtualModelValidationType,
  aiGatewayVirtualModelType,
  aiGatewayVirtualModelVersionType,
  accessPolicyType,
  accessPolicyVersionType,
  accessRoleType,
  accessRoleVersionType,
  agentInstanceType,
  agentTrackingCoverageType,
  agentTrackingFilterValuesType,
  agentTrackingIngestSourceType,
  agentTrackingMcpServerUsageType,
  agentTrackingMemberInsightsType,
  agentTrackingProviderCallsType,
  agentTrackingMemberType,
  agentTrackingSessionDetailType,
  agentTrackingSessionToolCallsType,
  agentTrackingSessionType,
  agentTrackingInstanceSettingsType,
  agentTrackingOrganizationSettingsType,
  agentTrackingProjectSettingsType,
  agentTrackingSetupStatusType,
  agentTrackingSkillUsageType,
  agentTrackingSpendBreakdownType,
  agentTrackingSpendReportType,
  agentTrackingSpendTimelineType,
  agentTrackingToolCallSessionType,
  agentTrackingViewType,
  agentType,
  apiKeyType,
  assistantConversationType,
  assistantMessageType,
  assistantType,
  auditLogStreamEventType,
  auditLogStreamType,
  auditLogType,
  authConfigSchemaType,
  authImportSchemaType,
  bootType,
  bucketEditorTokenType,
  cliDeviceType,
  configPreviewType,
  configSchemaType,
  consumerAccessListingType,
  consumerAccessRequestType,
  consumerAccessType,
  consumerActivityAgentType,
  consumerActivitySessionConnectionType,
  consumerAndProfileType,
  aiToolDetectionType,
  aiToolType,
  consumerDeviceDetectionCatalogType,
  consumerDeviceDetectionReportType,
  consumerDeviceSettingsType,
  consumerDeviceTelemetryTokenType,
  consumerDeviceType,
  consumerGroupType,
  consumerInviteType,
  consumerOAuthAuthorizationType,
  consumerOAuthTestAuthorizationType,
  consumerProfileType,
  consumerProviderType,
  consumerSessionType,
  consumerSurfaceProviderGroupType,
  consumerSurfaceType,
  consumerType,
  customProviderCommitType,
  customProviderDeploymentLogsType,
  customProviderDeploymentType,
  customProviderEnvType,
  customProviderEnvironmentType,
  // Custom Provider types
  customProviderType,
  customProviderVersionType,
  deploymentPreviewType,
  documentCommentThreadType,
  documentCommentType,
  documentEditTokenType,
  documentParticipantType,
  documentPermissionsType,
  documentType,
  documentVersionType,
  integrationEnclaveType,
  eventDeliveryAttemptType,
  eventDeliveryType,
  eventDestinationListenerType,
  eventDestinationType,
  fileLinkType,
  fileType,
  integrationFirewallAssignmentType,
  firewallType,
  flagsType,
  identityActorType,
  identityCredentialType,
  identityDelegationConfigType,
  identityDelegationRequestType,
  identityDelegationType,
  identityType,
  instanceListType,
  instanceType,
  integrationInstanceGroupProviderType,
  integrationInstanceGroupType,
  integrationInstanceProviderType,
  integrationInstanceType,
  integrationProviderType,
  integrationSetupSessionType,
  integrationType,
  keyProviderErrorType,
  keyProviderSetupInfoType,
  keyProviderType,
  keyProviderValidationType,
  machineAccessType,
  magicMcpEndpointType,
  magicMcpGroupType,
  magicMcpServerProviderType,
  magicMcpServerType,
  magicMcpSessionType,
  magicMcpTokenType,
  monitorAlertType,
  monitorType,
  namespacePropertyType,
  namespaceType,
  integrationInternetGatewayNetworkLogsType,
  networkPolicyRuleType,
  networkPolicyType,
  integrationInternetGatewayType,
  oauthApplicationClientSecretType,
  oauthApplicationType,
  oauthAuthorizationLogType,
  oauthAuthorizationRequestConsumerTargetType,
  oauthAuthorizationRequestType,
  oauthAuthorizationType,
  oauthInstallationType,
  oauthScopePermissionsType,
  organizationActorType,
  organizationAuditLogRetentionType,
  organizationConfigType,
  organizationInviteType,
  organizationLayoutType,
  organizationMemberType,
  organizationScopesType,
  organizationType,
  outpostAccessType,
  outpostCredentialType,
  outpostType,
  portalOAuthAuthorizationType,
  portalOAuthClientType,
  portalType,
  profileType,
  projectAiAnalysisConfigurationType,
  projectAuthConfigConfigurationType,
  projectBrandType,
  projectDataRetentionConfigurationType,
  projectIntegrationNamingConfigurationType,
  projectResourceOwnershipConfigurationType,
  projectReducedSubprocessorsConfigurationType,
  projectRetentionType,
  projectSessionlessMcpConfigurationType,
  projectSkillSyncConfigurationType,
  projectToolCallingConfigurationType,
  projectWorkforceConfigurationType,
  projectType,
  protoGuardAlertType,
  protoGuardConfigType,
  protoGuardSuppressionType,
  providerAuthConfigErrorGroupType,
  providerAuthConfigErrorType,
  providerAuthConfigEventType,
  providerAuthConfigType,
  providerAuthCredentialsType,
  providerAuthExportType,
  providerAuthImportType,
  providerAuthMethodType,
  providerConfigType,
  providerConfigVaultType,
  publicMcpServerClientType,
  publicMcpServerGrantType,
  publicMcpServerSlugAvailabilityType,
  publicMcpServerType,
  providerDeploymentType,
  providerInvocationType,
  providerInvocationsType,
  providerListingCategoryType,
  providerListingCollectionType,
  providerListingGroupType,
  providerListingType,
  providerRunLogsType,
  providerRunType,
  providerSessionType,
  providerSetupSessionEmailType,
  providerSetupSessionType,
  providerSpecificationChangeNotificationType,
  providerSpecificationType,
  providerTemplateType,
  providerToolType,
  providerToolsType,
  providerTriggerType,
  providerSecurityReviewRevisionType,
  providerSecurityReviewType,
  providerType,
  providerTypeType,
  providerVersionType,
  publisherType,
  resourceCountsType,
  ownershipAccessType,
  sandboxType,
  sandboxRegionType,
  sandboxSpecType,
  sandboxMachineType,
  sandboxMachineInstanceType,
  sandboxMachineOperationType,
  sandboxMachineEventType,
  sandboxMachineErrorType,
  sandboxMachineUsageType,
  sandboxMachineUsageTimelineType,
  sandboxMachineUsageSummaryType,
  sandboxMachineAccessType,
  sandboxMachineExecResultType,
  sandboxDiskType,
  sandboxDiskMountType,
  sandboxDiskResizeType,
  sandboxImageType,
  sandboxImageVersionType,
  sandboxImageBuildType,
  sandboxLogLinesType,
  scmAccountPreviewType,
  scmConnectionSetupType,
  scmConnectionType,
  scmProviderSetupType,
  scmProviderType,
  scmRepoPreviewType,
  scmRepoType,
  secretType,
  serviceAccountCredentialType,
  serviceAccountType,
  sessionConnectionType,
  providerIssueType,
  sessionErrorGroupType,
  sessionErrorType,
  sessionEventType,
  sessionMessageType,
  sessionParticipantType,
  sessionProviderType,
  sessionTemplateProviderType,
  sessionTemplateType,
  systemEventType,
  skillAgentType,
  skillFileChangeType,
  skillFileContentType,
  skillFileType,
  skillContentPreviewType,
  skillMcpAvailabilityType,
  skillConfigurationType,
  skillExportType,
  skillForkSyncType,
  skillGroupItemType,
  skillGroupType,
  skillImportType,
  skillItemType,
  skillMarketplacePluginType,
  skillMarketplaceRepositoryType,
  skillMarketplaceType,
  skillMergePlanType,
  skillMergeRequestCommentType,
  skillMergeRequestEventType,
  skillMergeRequestItemType,
  skillMergeRequestType,
  skillAccessType,
  skillParticipantType,
  skillPluginRepositoryType,
  skillPluginSkillType,
  skillSecurityReviewRevisionType,
  skillSecurityReviewType,
  skillPluginSkillGroupMatchType,
  skillPluginType,
  skillSyncRepositoryChecksType,
  skillSyncType,
  skillTemplateItemType,
  skillTemplateType,
  skillType,
  skillVersionSnapshotType,
  skillVersionType,
  storeItemListType,
  storeItemType,
  storeParticipantType,
  storePermissionsType,
  storeType,
  teamType,
  callbackEventType,
  callbackInstanceType,
  callbackTriggerSelectionOptionType,
  callbackType,
  chatAuthenticatedUserType,
  chatAuthorType,
  chatChannelType,
  chatCommandResponseType,
  chatConnectionProviderType,
  chatConnectionType,
  chatEventType,
  chatInstanceProviderType,
  chatInstanceType,
  chatMessageAttachmentType,
  chatMessageType,
  chatReactionListType,
  chatThreadType,
  chatType,
  chatTypingIndicatorType,
  chatWorkspaceType,
  incomingWebhookType,
  webhookRegistrationType,
  tokenType,
  toolCallType,
  usageType,
  instanceUsageSummaryType,
  instanceUsageTimelineType,
  userType,
  telemetryExportDestinationTestType,
  telemetryExportDestinationType,
  telemetryExportEventType,
  telemetryExportSourceType,
  webhookEventType
} from './types';

export let apiKeyPresenter = declarePresenter(apiKeyType, {
  mt_2025_01_01_dashboard: dashboardApiKeyPresenter,
  mt_2026_01_01_magnetar: v1ApiKeyPresenter
});

export let assistantPresenter = declarePresenter(assistantType, {
  mt_2025_01_01_dashboard: v1AssistantPresenter,
  mt_2026_01_01_magnetar: v1AssistantPresenter
});

export let assistantConversationPresenter = declarePresenter(assistantConversationType, {
  mt_2025_01_01_dashboard: v1AssistantConversationPresenter,
  mt_2026_01_01_magnetar: v1AssistantConversationPresenter
});

export let assistantMessagePresenter = declarePresenter(assistantMessageType, {
  mt_2025_01_01_dashboard: v1AssistantMessagePresenter,
  mt_2026_01_01_magnetar: v1AssistantMessagePresenter
});

export let oauthAuthorizationRequestPresenter = declarePresenter(
  oauthAuthorizationRequestType,
  {
    mt_2025_01_01_dashboard: v1OAuthAuthorizationRequestPresenter,
    mt_2026_01_01_magnetar: v1OAuthAuthorizationRequestPresenter
  }
);

export let oauthAuthorizationRequestConsumerTargetPresenter = declarePresenter(
  oauthAuthorizationRequestConsumerTargetType,
  {
    mt_2025_01_01_dashboard: v1OAuthAuthorizationRequestConsumerTargetPresenter,
    mt_2026_01_01_magnetar: v1OAuthAuthorizationRequestConsumerTargetPresenter
  }
);

export let oauthAuthorizationLogPresenter = declarePresenter(oauthAuthorizationLogType, {
  mt_2025_01_01_dashboard: v1OAuthAuthorizationLogPresenter,
  mt_2026_01_01_magnetar: v1OAuthAuthorizationLogPresenter
});

export let oauthApplicationPresenter = declarePresenter(oauthApplicationType, {
  mt_2025_01_01_dashboard: v1OAuthApplicationPresenter,
  mt_2026_01_01_magnetar: v1OAuthApplicationPresenter
});

export let oauthApplicationClientSecretPresenter = declarePresenter(
  oauthApplicationClientSecretType,
  {
    mt_2025_01_01_dashboard: v1OAuthApplicationClientSecretPresenter,
    mt_2026_01_01_magnetar: v1OAuthApplicationClientSecretPresenter
  }
);

export let oauthInstallationPresenter = declarePresenter(oauthInstallationType, {
  mt_2025_01_01_dashboard: v1OAuthInstallationPresenter,
  mt_2026_01_01_magnetar: v1OAuthInstallationPresenter
});

export let cliDevicePresenter = declarePresenter(cliDeviceType, {
  mt_2025_01_01_dashboard: v1CliDevicePresenter,
  mt_2026_01_01_magnetar: v1CliDevicePresenter
});

export let oauthAuthorizationPresenter = declarePresenter(oauthAuthorizationType, {
  mt_2025_01_01_dashboard: v1OAuthAuthorizationPresenter,
  mt_2026_01_01_magnetar: v1OAuthAuthorizationPresenter
});

export let serviceAccountPresenter = declarePresenter(serviceAccountType, {
  mt_2025_01_01_dashboard: v1ServiceAccountPresenter,
  mt_2026_01_01_magnetar: v1ServiceAccountPresenter
});

export let accessRolePresenter = declarePresenter(accessRoleType, {
  mt_2025_01_01_dashboard: v1AccessRolePresenter,
  mt_2026_01_01_magnetar: v1AccessRolePresenter
});

export let accessRoleVersionPresenter = declarePresenter(accessRoleVersionType, {
  mt_2025_01_01_dashboard: v1AccessRoleVersionPresenter,
  mt_2026_01_01_magnetar: v1AccessRoleVersionPresenter
});

export let accessPolicyPresenter = declarePresenter(accessPolicyType, {
  mt_2025_01_01_dashboard: v1AccessPolicyPresenter,
  mt_2026_01_01_magnetar: v1AccessPolicyPresenter
});

export let accessPolicyVersionPresenter = declarePresenter(accessPolicyVersionType, {
  mt_2025_01_01_dashboard: v1AccessPolicyVersionPresenter,
  mt_2026_01_01_magnetar: v1AccessPolicyVersionPresenter
});

export let serviceAccountCredentialPresenter = declarePresenter(serviceAccountCredentialType, {
  mt_2025_01_01_dashboard: v1ServiceAccountCredentialPresenter,
  mt_2026_01_01_magnetar: v1ServiceAccountCredentialPresenter
});

export let tokenPresenter = declarePresenter(tokenType, {
  mt_2025_01_01_dashboard: v1TokenPresenter,
  mt_2026_01_01_magnetar: v1TokenPresenter
});

export let instancePresenter = declarePresenter(instanceType, {
  mt_2025_01_01_dashboard: v1InstancePresenter,
  mt_2026_01_01_magnetar: v1InstancePresenter
});

export let instanceListPresenter = declarePresenter(instanceListType, {
  mt_2025_01_01_dashboard: v1InstanceListPresenter,
  mt_2026_01_01_magnetar: v1InstanceListPresenter
});

export let sandboxPresenter = declarePresenter(sandboxType, {
  mt_2025_01_01_dashboard: v1SandboxPresenter,
  mt_2026_01_01_magnetar: v1SandboxPresenter
});

export let machineAccessPresenter = declarePresenter(machineAccessType, {
  mt_2025_01_01_dashboard: v1MachineAccessPresenter,
  mt_2026_01_01_magnetar: v1MachineAccessPresenter
});

export let organizationActorPresenter = declarePresenter(organizationActorType, {
  mt_2025_01_01_dashboard: v1OrganizationActorPresenter,
  mt_2026_01_01_magnetar: v1OrganizationActorPresenter
});

export let organizationInvitePresenter = declarePresenter(organizationInviteType, {
  mt_2025_01_01_dashboard: v1OrganizationInvitePresenter,
  mt_2026_01_01_magnetar: v1OrganizationInvitePresenter
});

export let organizationMemberPresenter = declarePresenter(organizationMemberType, {
  mt_2025_01_01_dashboard: v1OrganizationMemberPresenter,
  mt_2026_01_01_magnetar: v1OrganizationMemberPresenter
});

export let organizationScopesPresenter = declarePresenter(organizationScopesType, {
  mt_2025_01_01_dashboard: v1OrganizationScopesPresenter,
  mt_2026_01_01_magnetar: v1OrganizationScopesPresenter
});

export let organizationPresenter = declarePresenter(organizationType, {
  mt_2025_01_01_dashboard: v1OrganizationPresenter,
  mt_2026_01_01_magnetar: v1OrganizationPresenter
});

export let outpostPresenter = declarePresenter(outpostType, {
  mt_2025_01_01_dashboard: v1OutpostPresenter,
  mt_2026_01_01_magnetar: v1OutpostPresenter
});

export let outpostCredentialPresenter = declarePresenter(outpostCredentialType, {
  mt_2025_01_01_dashboard: v1OutpostCredentialPresenter,
  mt_2026_01_01_magnetar: v1OutpostCredentialPresenter
});

export let outpostAccessPresenter = declarePresenter(outpostAccessType, {
  mt_2025_01_01_dashboard: v1OutpostAccessPresenter,
  mt_2026_01_01_magnetar: v1OutpostAccessPresenter
});

export let organizationConfigPresenter = declarePresenter(organizationConfigType, {
  mt_2025_01_01_dashboard: v1OrganizationConfigPresenter,
  mt_2026_01_01_magnetar: v1OrganizationConfigPresenter
});

export let organizationLayoutPresenter = declarePresenter(organizationLayoutType, {
  mt_2025_01_01_dashboard: v1OrganizationLayoutPresenter,
  mt_2026_01_01_magnetar: v1OrganizationLayoutPresenter
});

export let projectPresenter = declarePresenter(projectType, {
  mt_2025_01_01_dashboard: v1ProjectPresenter,
  mt_2026_01_01_magnetar: v1ProjectPresenter
});

export let auditLogPresenter = declarePresenter(auditLogType, {
  mt_2025_01_01_dashboard: v1AuditLogPresenter,
  mt_2026_01_01_magnetar: v1AuditLogPresenter
});

export let auditLogStreamPresenter = declarePresenter(auditLogStreamType, {
  mt_2025_01_01_dashboard: dashboardAuditLogStreamPresenter,
  mt_2026_01_01_magnetar: v1AuditLogStreamPresenter
});

export let auditLogStreamEventPresenter = declarePresenter(auditLogStreamEventType, {
  mt_2025_01_01_dashboard: v1AuditLogStreamEventPresenter,
  mt_2026_01_01_magnetar: v1AuditLogStreamEventPresenter
});

export let eventDestinationPresenter = declarePresenter(eventDestinationType, {
  mt_2025_01_01_dashboard: v1EventDestinationPresenter,
  mt_2026_01_01_magnetar: v1EventDestinationPresenter
});

export let eventDestinationListenerPresenter = declarePresenter(eventDestinationListenerType, {
  mt_2025_01_01_dashboard: v1EventDestinationListenerPresenter,
  mt_2026_01_01_magnetar: v1EventDestinationListenerPresenter
});

export let eventPresenter = declarePresenter(systemEventType, {
  mt_2025_01_01_dashboard: v1SystemEventPresenter,
  mt_2026_01_01_magnetar: v1SystemEventPresenter
});

export let eventListPresenter = declarePresenter(systemEventType, {
  mt_2025_01_01_dashboard: v1SystemEventListPresenter,
  mt_2026_01_01_magnetar: v1SystemEventListPresenter
});

export let eventDeliveryPresenter = declarePresenter(eventDeliveryType, {
  mt_2025_01_01_dashboard: v1EventDeliveryPresenter,
  mt_2026_01_01_magnetar: v1EventDeliveryPresenter
});

export let eventDeliveryAttemptPresenter = declarePresenter(eventDeliveryAttemptType, {
  mt_2025_01_01_dashboard: v1EventDeliveryAttemptPresenter,
  mt_2026_01_01_magnetar: v1EventDeliveryAttemptPresenter
});

export let webhookEventPresenter = declarePresenter(webhookEventType, {
  mt_2025_01_01_dashboard: v1WebhookEventPresenter,
  mt_2026_01_01_magnetar: v1WebhookEventPresenter
});

export let projectBrandPresenter = declarePresenter(projectBrandType, {
  mt_2025_01_01_dashboard: v1ProjectBrandPresenter,
  mt_2026_01_01_magnetar: v1ProjectBrandPresenter
});

export let projectRetentionPresenter = declarePresenter(projectRetentionType, {
  mt_2025_01_01_dashboard: v1ProjectRetentionPresenter,
  mt_2026_01_01_magnetar: v1ProjectRetentionPresenter
});

export let organizationAuditLogRetentionPresenter = declarePresenter(
  organizationAuditLogRetentionType,
  {
    mt_2025_01_01_dashboard: v1OrganizationAuditLogRetentionPresenter,
    mt_2026_01_01_magnetar: v1OrganizationAuditLogRetentionPresenter
  }
);

export let projectAuthConfigConfigurationPresenter = declarePresenter(
  projectAuthConfigConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectAuthConfigConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectAuthConfigConfigurationPresenter
  }
);

export let projectWorkforceConfigurationPresenter = declarePresenter(
  projectWorkforceConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectWorkforceConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectWorkforceConfigurationPresenter
  }
);

export let projectToolCallingConfigurationPresenter = declarePresenter(
  projectToolCallingConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectToolCallingConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectToolCallingConfigurationPresenter
  }
);

export let projectSessionlessMcpConfigurationPresenter = declarePresenter(
  projectSessionlessMcpConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectSessionlessMcpConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectSessionlessMcpConfigurationPresenter
  }
);

export let projectDataRetentionConfigurationPresenter = declarePresenter(
  projectDataRetentionConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectDataRetentionConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectDataRetentionConfigurationPresenter
  }
);

export let projectResourceOwnershipConfigurationPresenter = declarePresenter(
  projectResourceOwnershipConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectResourceOwnershipConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectResourceOwnershipConfigurationPresenter
  }
);

export let projectReducedSubprocessorsConfigurationPresenter = declarePresenter(
  projectReducedSubprocessorsConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectReducedSubprocessorsConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectReducedSubprocessorsConfigurationPresenter
  }
);

export let projectAiAnalysisConfigurationPresenter = declarePresenter(
  projectAiAnalysisConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectAiAnalysisConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectAiAnalysisConfigurationPresenter
  }
);

export let projectIntegrationNamingConfigurationPresenter = declarePresenter(
  projectIntegrationNamingConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectIntegrationNamingConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectIntegrationNamingConfigurationPresenter
  }
);

export let projectSkillSyncConfigurationPresenter = declarePresenter(
  projectSkillSyncConfigurationType,
  {
    mt_2025_01_01_dashboard: v1ProjectSkillSyncConfigurationPresenter,
    mt_2026_01_01_magnetar: v1ProjectSkillSyncConfigurationPresenter
  }
);

export let userPresenter = declarePresenter(userType, {
  mt_2025_01_01_dashboard: v1UserPresenter,
  mt_2026_01_01_magnetar: v1UserPresenter
});

export let namespacePresenter = declarePresenter(namespaceType, {
  mt_2025_01_01_dashboard: v1NamespacePresenter,
  mt_2026_01_01_magnetar: v1NamespacePresenter
});

export let namespacePropertyPresenter = declarePresenter(namespacePropertyType, {
  mt_2025_01_01_dashboard: v1NamespacePropertyPresenter,
  mt_2026_01_01_magnetar: v1NamespacePropertyPresenter
});

export let bootPresenter = declarePresenter(bootType, {
  mt_2025_01_01_dashboard: v1BootPresenter,
  mt_2026_01_01_magnetar: v1BootPresenter
});

export let consumerOAuthTestAuthorizationPresenter = declarePresenter(
  consumerOAuthTestAuthorizationType,
  {
    mt_2025_01_01_dashboard: v1ConsumerOAuthTestAuthorizationPresenter,
    mt_2026_01_01_magnetar: v1ConsumerOAuthTestAuthorizationPresenter
  }
);

export let filePresenter = declarePresenter(fileType, {
  mt_2025_01_01_dashboard: dashboardFilePresenter,
  mt_2026_01_01_magnetar: v1FilePresenter,
  mt_2026_04_01_consumer: dashboardFilePresenter
});

export let fileLinkPresenter = declarePresenter(fileLinkType, {
  mt_2025_01_01_dashboard: v1FileLinkPresenter,
  mt_2026_01_01_magnetar: v1FileLinkPresenter
});

export let documentPresenter = declarePresenter(documentType, {
  mt_2025_01_01_dashboard: dashboardDocumentPresenter,
  mt_2026_01_01_magnetar: v1DocumentPresenter
});

export let documentEditTokenPresenter = declarePresenter(documentEditTokenType, {
  mt_2025_01_01_dashboard: v1DocumentEditTokenPresenter,
  mt_2026_01_01_magnetar: v1DocumentEditTokenPresenter
});

export let documentPermissionsPresenter = declarePresenter(documentPermissionsType, {
  mt_2025_01_01_dashboard: v1DocumentPermissionsPresenter,
  mt_2026_01_01_magnetar: v1DocumentPermissionsPresenter
});

export let documentVersionPresenter = declarePresenter(documentVersionType, {
  mt_2025_01_01_dashboard: v1DocumentVersionPresenter,
  mt_2026_01_01_magnetar: v1DocumentVersionPresenter
});

export let documentParticipantPresenter = declarePresenter(documentParticipantType, {
  mt_2025_01_01_dashboard: v1DocumentParticipantPresenter,
  mt_2026_01_01_magnetar: v1DocumentParticipantPresenter
});

export let documentCommentThreadPresenter = declarePresenter(documentCommentThreadType, {
  mt_2025_01_01_dashboard: v1DocumentCommentThreadPresenter,
  mt_2026_01_01_magnetar: v1DocumentCommentThreadPresenter
});

export let documentCommentPresenter = declarePresenter(documentCommentType, {
  mt_2025_01_01_dashboard: v1DocumentCommentPresenter,
  mt_2026_01_01_magnetar: v1DocumentCommentPresenter
});

export let storePresenter = declarePresenter(storeType, {
  mt_2025_01_01_dashboard: v1StorePresenter,
  mt_2026_01_01_magnetar: v1StorePresenter
});

export let storePermissionsPresenter = declarePresenter(storePermissionsType, {
  mt_2025_01_01_dashboard: v1StorePermissionsPresenter,
  mt_2026_01_01_magnetar: v1StorePermissionsPresenter
});

export let storeItemPresenter = declarePresenter(storeItemType, {
  mt_2025_01_01_dashboard: v1StoreItemPresenter,
  mt_2026_01_01_magnetar: v1StoreItemPresenter
});

export let storeItemListPresenter = declarePresenter(storeItemListType, {
  mt_2025_01_01_dashboard: v1StoreItemListPresenter,
  mt_2026_01_01_magnetar: v1StoreItemListPresenter
});

export let storeParticipantPresenter = declarePresenter(storeParticipantType, {
  mt_2025_01_01_dashboard: v1StoreParticipantPresenter,
  mt_2026_01_01_magnetar: v1StoreParticipantPresenter
});

export let skillAgentPresenter = declarePresenter(skillAgentType, {
  mt_2025_01_01_dashboard: v1SkillAgentPresenter,
  mt_2026_01_01_magnetar: v1SkillAgentPresenter
});

export let skillFilePresenter = declarePresenter(skillFileType, {
  mt_2025_01_01_dashboard: v1SkillFilePresenter,
  mt_2026_01_01_magnetar: v1SkillFilePresenter
});

export let skillFileContentPresenter = declarePresenter(skillFileContentType, {
  mt_2025_01_01_dashboard: v1SkillFileContentPresenter,
  mt_2026_01_01_magnetar: v1SkillFileContentPresenter
});

export let skillFileChangePresenter = declarePresenter(skillFileChangeType, {
  mt_2025_01_01_dashboard: v1SkillFileChangePresenter,
  mt_2026_01_01_magnetar: v1SkillFileChangePresenter
});

export let skillContentPreviewPresenter = declarePresenter(skillContentPreviewType, {
  mt_2025_01_01_dashboard: v1SkillContentPreviewPresenter,
  mt_2026_01_01_magnetar: v1SkillContentPreviewPresenter
});

export let skillMcpAvailabilityPresenter = declarePresenter(skillMcpAvailabilityType, {
  mt_2025_01_01_dashboard: v1SkillMcpAvailabilityPresenter,
  mt_2026_01_01_magnetar: v1SkillMcpAvailabilityPresenter
});

export let skillConfigurationPresenter = declarePresenter(skillConfigurationType, {
  mt_2025_01_01_dashboard: v1SkillConfigurationPresenter,
  mt_2026_01_01_magnetar: v1SkillConfigurationPresenter
});

export let skillExportPresenter = declarePresenter(skillExportType, {
  mt_2025_01_01_dashboard: v1SkillExportPresenter,
  mt_2026_01_01_magnetar: v1SkillExportPresenter
});

export let skillImportPresenter = declarePresenter(skillImportType, {
  mt_2025_01_01_dashboard: v1SkillImportPresenter,
  mt_2026_01_01_magnetar: v1SkillImportPresenter
});

export let skillForkSyncPresenter = declarePresenter(skillForkSyncType, {
  mt_2025_01_01_dashboard: v1SkillForkSyncPresenter,
  mt_2026_01_01_magnetar: v1SkillForkSyncPresenter
});

export let skillMarketplacePresenter = declarePresenter(skillMarketplaceType, {
  mt_2025_01_01_dashboard: dashboardSkillMarketplacePresenter,
  mt_2026_01_01_magnetar: v1SkillMarketplacePresenter
});

export let skillMarketplacePluginPresenter = declarePresenter(skillMarketplacePluginType, {
  mt_2025_01_01_dashboard: dashboardSkillMarketplacePluginPresenter,
  mt_2026_01_01_magnetar: v1SkillMarketplacePluginPresenter
});

export let skillMarketplaceRepositoryPresenter = declarePresenter(
  skillMarketplaceRepositoryType,
  {
    mt_2025_01_01_dashboard: v1SkillMarketplaceRepositoryPresenter,
    mt_2026_01_01_magnetar: v1SkillMarketplaceRepositoryPresenter
  }
);

export let skillPluginPresenter = declarePresenter(skillPluginType, {
  mt_2025_01_01_dashboard: dashboardSkillPluginPresenter,
  mt_2026_01_01_magnetar: v1SkillPluginPresenter
});

export let skillPluginSkillGroupMatchPresenter = declarePresenter(
  skillPluginSkillGroupMatchType,
  {
    mt_2025_01_01_dashboard: v1SkillPluginSkillGroupMatchPresenter,
    mt_2026_01_01_magnetar: v1SkillPluginSkillGroupMatchPresenter
  }
);

export let skillPluginRepositoryPresenter = declarePresenter(skillPluginRepositoryType, {
  mt_2025_01_01_dashboard: v1SkillPluginRepositoryPresenter,
  mt_2026_01_01_magnetar: v1SkillPluginRepositoryPresenter
});

export let skillPluginSkillPresenter = declarePresenter(skillPluginSkillType, {
  mt_2025_01_01_dashboard: v1SkillPluginSkillPresenter,
  mt_2026_01_01_magnetar: v1SkillPluginSkillPresenter
});

export let skillSecurityReviewPresenter = declarePresenter(skillSecurityReviewType, {
  mt_2025_01_01_dashboard: v1SkillSecurityReviewPresenter,
  mt_2026_01_01_magnetar: v1SkillSecurityReviewPresenter
});

export let skillSecurityReviewRevisionPresenter = declarePresenter(
  skillSecurityReviewRevisionType,
  {
    mt_2025_01_01_dashboard: v1SkillSecurityReviewRevisionPresenter,
    mt_2026_01_01_magnetar: v1SkillSecurityReviewRevisionPresenter
  }
);

export let skillSyncPresenter = declarePresenter(skillSyncType, {
  mt_2025_01_01_dashboard: v1SkillSyncPresenter,
  mt_2026_01_01_magnetar: v1SkillSyncPresenter
});

export let skillSyncRepositoryChecksPresenter = declarePresenter(
  skillSyncRepositoryChecksType,
  {
    mt_2025_01_01_dashboard: v1SkillSyncRepositoryChecksPresenter,
    mt_2026_01_01_magnetar: v1SkillSyncRepositoryChecksPresenter
  }
);

export let skillAccessPresenter = declarePresenter(skillAccessType, {
  mt_2025_01_01_dashboard: v1SkillAccessPresenter,
  mt_2026_01_01_magnetar: v1SkillAccessPresenter
});

export let skillParticipantPresenter = declarePresenter(skillParticipantType, {
  mt_2025_01_01_dashboard: dashboardSkillParticipantPresenter,
  mt_2026_01_01_magnetar: v1SkillParticipantPresenter
});

export let skillVersionPresenter = declarePresenter(skillVersionType, {
  mt_2025_01_01_dashboard: v1SkillVersionPresenter,
  mt_2026_01_01_magnetar: v1SkillVersionPresenter
});

export let skillVersionSnapshotPresenter = declarePresenter(skillVersionSnapshotType, {
  mt_2025_01_01_dashboard: v1SkillVersionSnapshotPresenter,
  mt_2026_01_01_magnetar: v1SkillVersionSnapshotPresenter
});

export let skillMergeRequestPresenter = declarePresenter(skillMergeRequestType, {
  mt_2025_01_01_dashboard: v1SkillMergeRequestPresenter,
  mt_2026_01_01_magnetar: v1SkillMergeRequestPresenter
});

export let skillMergeRequestItemPresenter = declarePresenter(skillMergeRequestItemType, {
  mt_2025_01_01_dashboard: v1SkillMergeRequestItemPresenter,
  mt_2026_01_01_magnetar: v1SkillMergeRequestItemPresenter
});

export let skillMergeRequestCommentPresenter = declarePresenter(skillMergeRequestCommentType, {
  mt_2025_01_01_dashboard: v1SkillMergeRequestCommentPresenter,
  mt_2026_01_01_magnetar: v1SkillMergeRequestCommentPresenter
});

export let skillMergeRequestEventPresenter = declarePresenter(skillMergeRequestEventType, {
  mt_2025_01_01_dashboard: v1SkillMergeRequestEventPresenter,
  mt_2026_01_01_magnetar: v1SkillMergeRequestEventPresenter
});

export let skillMergePlanPresenter = declarePresenter(skillMergePlanType, {
  mt_2025_01_01_dashboard: v1SkillMergePlanPresenter,
  mt_2026_01_01_magnetar: v1SkillMergePlanPresenter
});

export let secretPresenter = declarePresenter(secretType, {
  mt_2025_01_01_dashboard: v1SecretPresenter,
  mt_2026_01_01_magnetar: v1SecretPresenter
});

export let keyProviderPresenter = declarePresenter(keyProviderType, {
  mt_2025_01_01_dashboard: v1KeyProviderPresenter,
  mt_2026_01_01_magnetar: v1KeyProviderPresenter
});

export let keyProviderErrorPresenter = declarePresenter(keyProviderErrorType, {
  mt_2025_01_01_dashboard: v1KeyProviderErrorPresenter,
  mt_2026_01_01_magnetar: v1KeyProviderErrorPresenter
});

export let keyProviderSetupInfoPresenter = declarePresenter(keyProviderSetupInfoType, {
  mt_2025_01_01_dashboard: v1KeyProviderSetupInfoPresenter,
  mt_2026_01_01_magnetar: v1KeyProviderSetupInfoPresenter
});

export let keyProviderValidationPresenter = declarePresenter(keyProviderValidationType, {
  mt_2025_01_01_dashboard: v1KeyProviderValidationPresenter,
  mt_2026_01_01_magnetar: v1KeyProviderValidationPresenter
});

export let usagePresenter = declarePresenter(usageType, {
  mt_2025_01_01_dashboard: v1UsagePresenter,
  mt_2026_01_01_magnetar: v1UsagePresenter
});

export let instanceUsageTimelinePresenter = declarePresenter(instanceUsageTimelineType, {
  mt_2025_01_01_dashboard: v1InstanceUsageTimelinePresenter,
  mt_2026_01_01_magnetar: v1InstanceUsageTimelinePresenter
});

export let instanceUsageSummaryPresenter = declarePresenter(instanceUsageSummaryType, {
  mt_2025_01_01_dashboard: v1InstanceUsageSummaryPresenter,
  mt_2026_01_01_magnetar: v1InstanceUsageSummaryPresenter
});

export let profilePresenter = declarePresenter(profileType, {
  mt_2025_01_01_dashboard: v1ProfilePresenter,
  mt_2026_01_01_magnetar: v1ProfilePresenter
});

export let flagsPresenter = declarePresenter(flagsType, {
  mt_2025_01_01_dashboard: v1FlagsPresenter,
  mt_2026_01_01_magnetar: v1FlagsPresenter
});

export let callbackPresenter = declarePresenter(callbackType, {
  mt_2025_01_01_dashboard: dashboardCallbackPresenter,
  mt_2026_01_01_magnetar: v1CallbackPresenter
});

export let callbackTriggerSelectionOptionPresenter = declarePresenter(
  callbackTriggerSelectionOptionType,
  {
    mt_2025_01_01_dashboard: v1CallbackTriggerSelectionOptionPresenter,
    mt_2026_01_01_magnetar: v1CallbackTriggerSelectionOptionPresenter
  }
);

export let callbackInstancePresenter = declarePresenter(callbackInstanceType, {
  mt_2025_01_01_dashboard: dashboardCallbackInstancePresenter,
  mt_2026_01_01_magnetar: v1CallbackInstancePresenter
});

export let callbackEventPresenter = declarePresenter(callbackEventType, {
  mt_2025_01_01_dashboard: v1CallbackEventPresenter,
  mt_2026_01_01_magnetar: v1CallbackEventPresenter
});

export let callbackEventListPresenter = declarePresenter(callbackEventType, {
  mt_2025_01_01_dashboard: v1CallbackEventListPresenter,
  mt_2026_01_01_magnetar: v1CallbackEventListPresenter
});

export let chatWorkspacePresenter = declarePresenter(chatWorkspaceType, {
  mt_2025_01_01_dashboard: v1ChatWorkspacePresenter,
  mt_2026_01_01_magnetar: v1ChatWorkspacePresenter
});

export let chatChannelPresenter = declarePresenter(chatChannelType, {
  mt_2025_01_01_dashboard: v1ChatChannelPresenter,
  mt_2026_01_01_magnetar: v1ChatChannelPresenter
});

export let chatThreadPresenter = declarePresenter(chatThreadType, {
  mt_2025_01_01_dashboard: v1ChatThreadPresenter,
  mt_2026_01_01_magnetar: v1ChatThreadPresenter
});

export let chatAuthorPresenter = declarePresenter(chatAuthorType, {
  mt_2025_01_01_dashboard: v1ChatAuthorPresenter,
  mt_2026_01_01_magnetar: v1ChatAuthorPresenter
});

export let chatMessageAttachmentPresenter = declarePresenter(chatMessageAttachmentType, {
  mt_2025_01_01_dashboard: v1ChatMessageAttachmentPresenter,
  mt_2026_01_01_magnetar: v1ChatMessageAttachmentPresenter
});

export let chatMessagePresenter = declarePresenter(chatMessageType, {
  mt_2025_01_01_dashboard: v1ChatMessagePresenter,
  mt_2026_01_01_magnetar: v1ChatMessagePresenter
});

export let chatEventPresenter = declarePresenter(chatEventType, {
  mt_2025_01_01_dashboard: dashboardChatEventPresenter,
  mt_2026_01_01_magnetar: v1ChatEventPresenter
});

export let chatEventListPresenter = declarePresenter(chatEventType, {
  mt_2025_01_01_dashboard: dashboardChatEventListPresenter,
  mt_2026_01_01_magnetar: v1ChatEventListPresenter
});

export let chatPresenter = declarePresenter(chatType, {
  mt_2025_01_01_dashboard: v1ChatPresenter,
  mt_2026_01_01_magnetar: v1ChatPresenter
});

export let chatConnectionPresenter = declarePresenter(chatConnectionType, {
  mt_2025_01_01_dashboard: dashboardChatConnectionPresenter,
  mt_2026_01_01_magnetar: v1ChatConnectionPresenter
});

export let chatConnectionProviderPresenter = declarePresenter(chatConnectionProviderType, {
  mt_2025_01_01_dashboard: dashboardChatConnectionProviderPresenter,
  mt_2026_01_01_magnetar: v1ChatConnectionProviderPresenter
});

export let chatInstancePresenter = declarePresenter(chatInstanceType, {
  mt_2025_01_01_dashboard: v1ChatInstancePresenter,
  mt_2026_01_01_magnetar: v1ChatInstancePresenter
});

export let chatInstanceProviderPresenter = declarePresenter(chatInstanceProviderType, {
  mt_2025_01_01_dashboard: v1ChatInstanceProviderPresenter,
  mt_2026_01_01_magnetar: v1ChatInstanceProviderPresenter
});

export let chatTypingIndicatorPresenter = declarePresenter(chatTypingIndicatorType, {
  mt_2025_01_01_dashboard: v1ChatTypingIndicatorPresenter,
  mt_2026_01_01_magnetar: v1ChatTypingIndicatorPresenter
});

export let chatCommandResponsePresenter = declarePresenter(chatCommandResponseType, {
  mt_2025_01_01_dashboard: v1ChatCommandResponsePresenter,
  mt_2026_01_01_magnetar: v1ChatCommandResponsePresenter
});

export let chatReactionListPresenter = declarePresenter(chatReactionListType, {
  mt_2025_01_01_dashboard: v1ChatReactionListPresenter,
  mt_2026_01_01_magnetar: v1ChatReactionListPresenter
});

export let chatAuthenticatedUserPresenter = declarePresenter(chatAuthenticatedUserType, {
  mt_2025_01_01_dashboard: v1ChatAuthenticatedUserPresenter,
  mt_2026_01_01_magnetar: v1ChatAuthenticatedUserPresenter
});

export let webhookRegistrationPresenter = declarePresenter(webhookRegistrationType, {
  mt_2025_01_01_dashboard: v1WebhookRegistrationPresenter,
  mt_2026_01_01_magnetar: v1WebhookRegistrationPresenter
});

export let incomingWebhookPresenter = declarePresenter(incomingWebhookType, {
  mt_2025_01_01_dashboard: dashboardIncomingWebhookPresenter,
  mt_2026_01_01_magnetar: v1IncomingWebhookPresenter
});

export let incomingWebhookListPresenter = declarePresenter(incomingWebhookType, {
  mt_2025_01_01_dashboard: v1IncomingWebhookPresenter,
  mt_2026_01_01_magnetar: v1IncomingWebhookPresenter
});

export let teamPresenter = declarePresenter(teamType, {
  mt_2025_01_01_dashboard: v1TeamPresenter,
  mt_2026_01_01_magnetar: v1TeamPresenter
});

export let oauthScopePermissionsPresenter = declarePresenter(oauthScopePermissionsType, {
  mt_2025_01_01_dashboard: v1OAuthScopePermissionsPresenter,
  mt_2026_01_01_magnetar: v1OAuthScopePermissionsPresenter
});

export let consumerGroupPresenter = declarePresenter(consumerGroupType, {
  mt_2025_01_01_dashboard: dashboardConsumerGroupPresenter,
  mt_2026_01_01_magnetar: v1ConsumerGroupPresenter,
  mt_2026_04_01_consumer: v1ConsumerGroupPresenter
});

export let consumerAccessPresenter = declarePresenter(consumerAccessType, {
  mt_2025_01_01_dashboard: v1ConsumerAccessPresenter,
  mt_2026_01_01_magnetar: v1ConsumerAccessPresenter
});

export let consumerAccessListingPresenter = declarePresenter(consumerAccessListingType, {
  mt_2025_01_01_dashboard: v1ConsumerAccessListingPresenter,
  mt_2026_01_01_magnetar: v1ConsumerAccessListingPresenter
});

export let consumerAccessRequestPresenter = declarePresenter(consumerAccessRequestType, {
  mt_2025_01_01_dashboard: v1ConsumerAccessRequestPresenter,
  mt_2026_01_01_magnetar: v1ConsumerAccessRequestPresenter,
  mt_2026_04_01_consumer: v1ConsumerAccessRequestPresenter
});

export let consumerInvitePresenter = declarePresenter(consumerInviteType, {
  mt_2025_01_01_dashboard: v1ConsumerInvitePresenter,
  mt_2026_01_01_magnetar: v1ConsumerInvitePresenter
});

export let consumerPresenter = declarePresenter(consumerType, {
  mt_2025_01_01_dashboard: dashboardConsumerPresenter,
  mt_2026_01_01_magnetar: v1ConsumerPresenter
});

export let consumerProfilePresenter = declarePresenter(consumerProfileType, {
  mt_2025_01_01_dashboard: dashboardConsumerProfilePresenter,
  mt_2026_01_01_magnetar: v1ConsumerProfilePresenter,
  mt_2026_04_01_consumer: v1ConsumerProfilePresenter
});

export let consumerAndProfilePresenter = declarePresenter(consumerAndProfileType, {
  mt_2025_01_01_dashboard: v1ConsumerAndProfilePresenter,
  mt_2026_01_01_magnetar: v1ConsumerAndProfilePresenter
});

export let consumerSurfacePresenter = declarePresenter(consumerSurfaceType, {
  mt_2025_01_01_dashboard: v1ConsumerSurfacePresenter,
  mt_2026_01_01_magnetar: v1ConsumerSurfacePresenter
});

export let consumerSurfaceProviderGroupPresenter = declarePresenter(
  consumerSurfaceProviderGroupType,
  {
    mt_2025_01_01_dashboard: v1ConsumerSurfaceProviderGroupPresenter,
    mt_2026_01_01_magnetar: v1ConsumerSurfaceProviderGroupPresenter,
    mt_2026_04_01_consumer: v1ConsumerSurfaceProviderGroupPresenter
  }
);

export let consumerSessionPresenter = declarePresenter(consumerSessionType, {
  mt_2025_01_01_dashboard: v1ConsumerSessionPresenter,
  mt_2026_01_01_magnetar: v1ConsumerSessionPresenter,
  mt_2026_04_01_consumer: v1ConsumerSessionPresenter
});

export let consumerDevicePresenter = declarePresenter(consumerDeviceType, {
  mt_2025_01_01_dashboard: v1ConsumerDevicePresenter,
  mt_2026_01_01_magnetar: v1ConsumerDevicePresenter,
  mt_2026_04_01_consumer: consumerConsumerDevicePresenter
});

export let consumerDeviceDetectionReportPresenter = declarePresenter(
  consumerDeviceDetectionReportType,
  {
    mt_2025_01_01_dashboard: v1ConsumerDeviceDetectionReportPresenter,
    mt_2026_01_01_magnetar: v1ConsumerDeviceDetectionReportPresenter,
    mt_2026_04_01_consumer: v1ConsumerDeviceDetectionReportPresenter
  }
);

export let consumerDeviceDetectionCatalogPresenter = declarePresenter(
  consumerDeviceDetectionCatalogType,
  {
    mt_2025_01_01_dashboard: v1ConsumerDeviceDetectionCatalogPresenter,
    mt_2026_01_01_magnetar: v1ConsumerDeviceDetectionCatalogPresenter,
    mt_2026_04_01_consumer: v1ConsumerDeviceDetectionCatalogPresenter
  }
);

export let consumerDeviceSettingsPresenter = declarePresenter(consumerDeviceSettingsType, {
  mt_2025_01_01_dashboard: v1ConsumerDeviceSettingsPresenter,
  mt_2026_01_01_magnetar: v1ConsumerDeviceSettingsPresenter,
  mt_2026_04_01_consumer: v1ConsumerDeviceSettingsPresenter
});

export let aiToolPresenter = declarePresenter(aiToolType, {
  mt_2025_01_01_dashboard: v1AiToolPresenter,
  mt_2026_01_01_magnetar: v1AiToolPresenter,
  mt_2026_04_01_consumer: v1AiToolPresenter
});

export let aiToolDetectionPresenter = declarePresenter(aiToolDetectionType, {
  mt_2025_01_01_dashboard: v1AiToolDetectionPresenter,
  mt_2026_01_01_magnetar: v1AiToolDetectionPresenter,
  mt_2026_04_01_consumer: v1AiToolDetectionPresenter
});

export let consumerDeviceTelemetryTokenPresenter = declarePresenter(
  consumerDeviceTelemetryTokenType,
  {
    mt_2025_01_01_dashboard: v1ConsumerDeviceTelemetryTokenPresenter,
    mt_2026_01_01_magnetar: v1ConsumerDeviceTelemetryTokenPresenter,
    mt_2026_04_01_consumer: v1ConsumerDeviceTelemetryTokenPresenter
  }
);

export let agentTrackingIngestSourcePresenter = declarePresenter(
  agentTrackingIngestSourceType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingIngestSourcePresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingIngestSourcePresenter
  }
);

export let agentTrackingSpendTimelinePresenter = declarePresenter(
  agentTrackingSpendTimelineType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingSpendTimelinePresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingSpendTimelinePresenter
  }
);

export let agentTrackingSpendBreakdownPresenter = declarePresenter(
  agentTrackingSpendBreakdownType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingSpendBreakdownPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingSpendBreakdownPresenter
  }
);

export let agentTrackingSpendReportPresenter = declarePresenter(agentTrackingSpendReportType, {
  mt_2025_01_01_dashboard: v1AgentTrackingSpendReportPresenter,
  mt_2026_01_01_magnetar: v1AgentTrackingSpendReportPresenter
});

export let agentTrackingSessionPresenter = declarePresenter(agentTrackingSessionType, {
  mt_2025_01_01_dashboard: v1AgentTrackingSessionPresenter,
  mt_2026_01_01_magnetar: v1AgentTrackingSessionPresenter
});

export let agentTrackingSessionDetailPresenter = declarePresenter(
  agentTrackingSessionDetailType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingSessionDetailPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingSessionDetailPresenter
  }
);

export let agentTrackingSessionToolCallsPresenter = declarePresenter(
  agentTrackingSessionToolCallsType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingSessionToolCallsPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingSessionToolCallsPresenter
  }
);

export let agentTrackingToolCallSessionPresenter = declarePresenter(
  agentTrackingToolCallSessionType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingToolCallSessionPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingToolCallSessionPresenter
  }
);

export let agentTrackingFilterValuesPresenter = declarePresenter(
  agentTrackingFilterValuesType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingFilterValuesPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingFilterValuesPresenter
  }
);

export let agentTrackingMemberPresenter = declarePresenter(agentTrackingMemberType, {
  mt_2025_01_01_dashboard: v1AgentTrackingMemberPresenter,
  mt_2026_01_01_magnetar: v1AgentTrackingMemberPresenter
});

export let agentTrackingMemberInsightsPresenter = declarePresenter(
  agentTrackingMemberInsightsType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingMemberInsightsPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingMemberInsightsPresenter
  }
);

export let agentTrackingSkillUsagePresenter = declarePresenter(agentTrackingSkillUsageType, {
  mt_2025_01_01_dashboard: v1AgentTrackingSkillUsagePresenter,
  mt_2026_01_01_magnetar: v1AgentTrackingSkillUsagePresenter
});

export let agentTrackingMcpServerUsagePresenter = declarePresenter(
  agentTrackingMcpServerUsageType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingMcpServerUsagePresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingMcpServerUsagePresenter
  }
);

export let agentTrackingProviderCallsPresenter = declarePresenter(
  agentTrackingProviderCallsType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingProviderCallsPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingProviderCallsPresenter
  }
);

export let agentTrackingOrganizationSettingsPresenter = declarePresenter(
  agentTrackingOrganizationSettingsType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingOrganizationSettingsPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingOrganizationSettingsPresenter
  }
);

export let agentTrackingProjectSettingsPresenter = declarePresenter(
  agentTrackingProjectSettingsType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingProjectSettingsPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingProjectSettingsPresenter
  }
);

export let agentTrackingInstanceSettingsPresenter = declarePresenter(
  agentTrackingInstanceSettingsType,
  {
    mt_2025_01_01_dashboard: v1AgentTrackingInstanceSettingsPresenter,
    mt_2026_01_01_magnetar: v1AgentTrackingInstanceSettingsPresenter
  }
);

export let agentTrackingSetupStatusPresenter = declarePresenter(agentTrackingSetupStatusType, {
  mt_2025_01_01_dashboard: v1AgentTrackingSetupStatusPresenter,
  mt_2026_01_01_magnetar: v1AgentTrackingSetupStatusPresenter
});

export let agentTrackingCoveragePresenter = declarePresenter(agentTrackingCoverageType, {
  mt_2025_01_01_dashboard: v1AgentTrackingCoveragePresenter,
  mt_2026_01_01_magnetar: v1AgentTrackingCoveragePresenter
});

export let agentTrackingViewPresenter = declarePresenter(agentTrackingViewType, {
  mt_2025_01_01_dashboard: v1AgentTrackingViewPresenter,
  mt_2026_01_01_magnetar: v1AgentTrackingViewPresenter
});

export let consumerOAuthAuthorizationPresenter = declarePresenter(
  consumerOAuthAuthorizationType,
  {
    mt_2025_01_01_dashboard: v1ConsumerOAuthAuthorizationPresenter,
    mt_2026_01_01_magnetar: v1ConsumerOAuthAuthorizationPresenter,
    mt_2026_04_01_consumer: v1ConsumerOAuthAuthorizationPresenter
  }
);

export let consumerProviderPresenter = declarePresenter(consumerProviderType, {
  mt_2025_01_01_dashboard: v1ConsumerProviderPresenter,
  mt_2026_01_01_magnetar: v1ConsumerProviderPresenter,
  mt_2026_04_01_consumer: v1ConsumerProviderPresenter
});

export let consumerActivityAgentPresenter = declarePresenter(consumerActivityAgentType, {
  mt_2025_01_01_dashboard: v1ConsumerActivityAgentPresenter,
  mt_2026_01_01_magnetar: v1ConsumerActivityAgentPresenter,
  mt_2026_04_01_consumer: v1ConsumerActivityAgentPresenter
});

export let consumerActivitySessionConnectionPresenter = declarePresenter(
  consumerActivitySessionConnectionType,
  {
    mt_2025_01_01_dashboard: v1ConsumerActivitySessionConnectionPresenter,
    mt_2026_01_01_magnetar: v1ConsumerActivitySessionConnectionPresenter,
    mt_2026_04_01_consumer: v1ConsumerActivitySessionConnectionPresenter
  }
);

export let portalOAuthClientPresenter = declarePresenter(portalOAuthClientType, {
  mt_2025_01_01_dashboard: v1PortalOAuthClientPresenter,
  mt_2026_01_01_magnetar: v1PortalOAuthClientPresenter,
  mt_2026_04_01_consumer: v1PortalOAuthClientPresenter
});

export let portalOAuthAuthorizationPresenter = declarePresenter(portalOAuthAuthorizationType, {
  mt_2025_01_01_dashboard: v1PortalOAuthAuthorizationPresenter,
  mt_2026_01_01_magnetar: v1PortalOAuthAuthorizationPresenter,
  mt_2026_04_01_consumer: v1PortalOAuthAuthorizationPresenter
});

export let portalPresenter = declarePresenter(portalType, {
  mt_2025_01_01_dashboard: dashboardPortalPresenter,
  mt_2026_01_01_magnetar: v1PortalPresenter
});

export let providerTemplatePresenter = declarePresenter(providerTemplateType, {
  mt_2025_01_01_dashboard: v1ProviderTemplatePresenter,
  mt_2026_01_01_magnetar: v1ProviderTemplatePresenter
});

export let magicMcpServerPresenter = declarePresenter(magicMcpServerType, {
  mt_2025_01_01_dashboard: dashboardMagicMcpServerPresenter,
  mt_2026_01_01_magnetar: v1MagicMcpServerPresenter,
  mt_2026_04_01_consumer: consumerMagicMcpServerPresenter
});

export let magicMcpServerProviderPresenter = declarePresenter(magicMcpServerProviderType, {
  mt_2025_01_01_dashboard: dashboardMagicMcpServerProviderPresenter,
  mt_2026_01_01_magnetar: v1MagicMcpServerProviderPresenter,
  mt_2026_04_01_consumer: v1MagicMcpServerProviderPresenter
});

export let magicMcpEndpointPresenter = declarePresenter(magicMcpEndpointType, {
  mt_2025_01_01_dashboard: v1MagicMcpEndpointPresenter,
  mt_2026_01_01_magnetar: v1MagicMcpEndpointPresenter,
  mt_2026_04_01_consumer: consumerMagicMcpEndpointPresenter
});

export let magicMcpSessionPresenter = declarePresenter(magicMcpSessionType, {
  mt_2025_01_01_dashboard: v1MagicMcpSessionPresenter,
  mt_2026_01_01_magnetar: v1MagicMcpSessionPresenter,
  mt_2026_04_01_consumer: consumerMagicMcpSessionPresenter
});

export let magicMcpTokenPresenter = declarePresenter(magicMcpTokenType, {
  mt_2025_01_01_dashboard: v1MagicMcpTokenPresenter,
  mt_2026_01_01_magnetar: v1MagicMcpTokenPresenter,
  mt_2026_04_01_consumer: consumerMagicMcpTokenPresenter
});

export let magicMcpGroupPresenter = declarePresenter(magicMcpGroupType, {
  mt_2025_01_01_dashboard: v1MagicMcpGroupPresenter,
  mt_2026_01_01_magnetar: v1MagicMcpGroupPresenter,
  mt_2026_04_01_consumer: v1MagicMcpGroupPresenter
});

export let publisherPresenter = declarePresenter(publisherType, {
  mt_2025_01_01_dashboard: v1PublisherPresenter,
  mt_2026_01_01_magnetar: v1PublisherPresenter
});

export let agentPresenter = declarePresenter(agentType, {
  mt_2025_01_01_dashboard: v1AgentPresenter,
  mt_2026_01_01_magnetar: v1AgentPresenter,
  mt_2026_04_01_consumer: v1AgentPresenter
});

export let agentInstancePresenter = declarePresenter(agentInstanceType, {
  mt_2025_01_01_dashboard: v1AgentInstancePresenter,
  mt_2026_01_01_magnetar: v1AgentInstancePresenter
});

export let providerVersionPresenter = declarePresenter(providerVersionType, {
  mt_2025_01_01_dashboard: v1ProviderVersionPresenter,
  mt_2026_01_01_magnetar: v1ProviderVersionPresenter,
  mt_2026_04_01_consumer: v1ProviderVersionPresenter
});

export let providerSecurityReviewPresenter = declarePresenter(providerSecurityReviewType, {
  mt_2025_01_01_dashboard: v1ProviderSecurityReviewPresenter,
  mt_2026_01_01_magnetar: v1ProviderSecurityReviewPresenter
});

export let providerSecurityReviewRevisionPresenter = declarePresenter(
  providerSecurityReviewRevisionType,
  {
    mt_2025_01_01_dashboard: v1ProviderSecurityReviewRevisionPresenter,
    mt_2026_01_01_magnetar: v1ProviderSecurityReviewRevisionPresenter
  }
);

export let providerPresenter = declarePresenter(providerType, {
  mt_2025_01_01_dashboard: dashboardProviderPresenter,
  mt_2026_01_01_magnetar: v1ProviderPresenter,
  mt_2026_04_01_consumer: v1ProviderPresenter
});

export let identityPresenter = declarePresenter(identityType, {
  mt_2025_01_01_dashboard: v1IdentityPresenter,
  mt_2026_01_01_magnetar: v1IdentityPresenter
});

export let identityActorPresenter = declarePresenter(identityActorType, {
  mt_2025_01_01_dashboard: dashboardIdentityActorPresenter,
  mt_2026_01_01_magnetar: v1IdentityActorPresenter
});

export let identityCredentialPresenter = declarePresenter(identityCredentialType, {
  mt_2025_01_01_dashboard: v1IdentityCredentialPresenter,
  mt_2026_01_01_magnetar: v1IdentityCredentialPresenter,
  mt_2026_04_01_consumer: v1IdentityCredentialPresenter
});

export let identityDelegationPresenter = declarePresenter(identityDelegationType, {
  mt_2025_01_01_dashboard: v1IdentityDelegationPresenter,
  mt_2026_01_01_magnetar: v1IdentityDelegationPresenter
});

export let identityDelegationConfigPresenter = declarePresenter(identityDelegationConfigType, {
  mt_2025_01_01_dashboard: v1IdentityDelegationConfigPresenter,
  mt_2026_01_01_magnetar: v1IdentityDelegationConfigPresenter
});

export let identityDelegationRequestPresenter = declarePresenter(
  identityDelegationRequestType,
  {
    mt_2025_01_01_dashboard: v1IdentityDelegationRequestPresenter,
    mt_2026_01_01_magnetar: v1IdentityDelegationRequestPresenter
  }
);

export let providerTypePresenter = declarePresenter(providerTypeType, {
  mt_2025_01_01_dashboard: v1ProviderTypePresenter,
  mt_2026_01_01_magnetar: v1ProviderTypePresenter
});

export let providerCategoryPresenter = declarePresenter(providerListingCategoryType, {
  mt_2025_01_01_dashboard: v1ProviderListingCategoryPresenter,
  mt_2026_01_01_magnetar: v1ProviderListingCategoryPresenter,
  mt_2026_04_01_consumer: v1ProviderListingCategoryPresenter
});

export let providerCollectionPresenter = declarePresenter(providerListingCollectionType, {
  mt_2025_01_01_dashboard: v1ProviderListingCollectionPresenter,
  mt_2026_01_01_magnetar: v1ProviderListingCollectionPresenter,
  mt_2026_04_01_consumer: v1ProviderListingCollectionPresenter
});

export let providerGroupPresenter = declarePresenter(providerListingGroupType, {
  mt_2025_01_01_dashboard: v1ProviderListingGroupPresenter,
  mt_2026_01_01_magnetar: v1ProviderListingGroupPresenter
});

export let providerListingPresenter = declarePresenter(providerListingType, {
  mt_2025_01_01_dashboard: dashboardProviderListingPresenter,
  mt_2026_01_01_magnetar: v1ProviderListingPresenter,
  mt_2026_04_01_consumer: v1ProviderListingPresenter
});

export let providerToolPresenter = declarePresenter(providerToolType, {
  mt_2025_01_01_dashboard: v1ProviderToolPresenter,
  mt_2026_01_01_magnetar: v1ProviderToolPresenter
});

export let providerToolsPresenter = declarePresenter(providerToolsType, {
  mt_2025_01_01_dashboard: v1ProviderToolsPresenter,
  mt_2026_01_01_magnetar: v1ProviderToolsPresenter
});

export let providerTriggerPresenter = declarePresenter(providerTriggerType, {
  mt_2025_01_01_dashboard: v1ProviderTriggerPresenter,
  mt_2026_01_01_magnetar: v1ProviderTriggerPresenter
});

export let providerAuthMethodPresenter = declarePresenter(providerAuthMethodType, {
  mt_2025_01_01_dashboard: v1ProviderAuthMethodPresenter,
  mt_2026_01_01_magnetar: v1ProviderAuthMethodPresenter
});

export let providerSpecificationPresenter = declarePresenter(providerSpecificationType, {
  mt_2025_01_01_dashboard: v1ProviderSpecificationPresenter,
  mt_2026_01_01_magnetar: v1ProviderSpecificationPresenter,
  mt_2026_04_01_consumer: v1ProviderSpecificationPresenter
});

export let providerSpecificationChangeNotificationPresenter = declarePresenter(
  providerSpecificationChangeNotificationType,
  {
    mt_2025_01_01_dashboard: v1ProviderSpecificationChangeNotificationPresenter,
    mt_2026_01_01_magnetar: v1ProviderSpecificationChangeNotificationPresenter
  }
);

export let monitorPresenter = declarePresenter(monitorType, {
  mt_2025_01_01_dashboard: v1MonitorPresenter,
  mt_2026_01_01_magnetar: v1MonitorPresenter
});

export let monitorAlertPresenter = declarePresenter(monitorAlertType, {
  mt_2025_01_01_dashboard: v1MonitorAlertPresenter,
  mt_2026_01_01_magnetar: v1MonitorAlertPresenter
});

export let protoGuardAlertPresenter = declarePresenter(protoGuardAlertType, {
  mt_2025_01_01_dashboard: v1ProtoGuardAlertPresenter,
  mt_2026_01_01_magnetar: v1ProtoGuardAlertPresenter
});

export let protoGuardConfigPresenter = declarePresenter(protoGuardConfigType, {
  mt_2025_01_01_dashboard: v1ProtoGuardConfigPresenter,
  mt_2026_01_01_magnetar: v1ProtoGuardConfigPresenter
});

export let protoGuardSuppressionPresenter = declarePresenter(protoGuardSuppressionType, {
  mt_2025_01_01_dashboard: v1ProtoGuardSuppressionPresenter,
  mt_2026_01_01_magnetar: v1ProtoGuardSuppressionPresenter
});

export let providerDeploymentPresenter = declarePresenter(providerDeploymentType, {
  mt_2025_01_01_dashboard: v1ProviderDeploymentPresenter,
  mt_2026_01_01_magnetar: v1ProviderDeploymentPresenter
});

export let providerDeploymentPreviewPresenter = declarePresenter(deploymentPreviewType, {
  mt_2025_01_01_dashboard: v1ProviderDeploymentPreviewPresenter,
  mt_2026_01_01_magnetar: v1ProviderDeploymentPreviewPresenter
});

export let providerConfigPresenter = declarePresenter(providerConfigType, {
  mt_2025_01_01_dashboard: dashboardConfigPresenter,
  mt_2026_01_01_magnetar: v1ConfigPresenter
});

export let providerConfigPreviewPresenter = declarePresenter(configPreviewType, {
  mt_2025_01_01_dashboard: v1ProviderConfigPreviewPresenter,
  mt_2026_01_01_magnetar: v1ProviderConfigPreviewPresenter
});

export let providerConfigVaultPresenter = declarePresenter(providerConfigVaultType, {
  mt_2025_01_01_dashboard: v1ProviderConfigVaultPresenter,
  mt_2026_01_01_magnetar: v1ProviderConfigVaultPresenter
});

export let publicMcpServerPresenter = declarePresenter(publicMcpServerType, {
  mt_2025_01_01_dashboard: dashboardPublicMcpServerPresenter,
  mt_2026_01_01_magnetar: dashboardPublicMcpServerPresenter
});

export let publicMcpServerGrantPresenter = declarePresenter(publicMcpServerGrantType, {
  mt_2025_01_01_dashboard: dashboardPublicMcpServerGrantPresenter,
  mt_2026_01_01_magnetar: dashboardPublicMcpServerGrantPresenter
});

export let publicMcpServerClientPresenter = declarePresenter(publicMcpServerClientType, {
  mt_2025_01_01_dashboard: dashboardPublicMcpServerClientPresenter,
  mt_2026_01_01_magnetar: dashboardPublicMcpServerClientPresenter
});

export let publicMcpServerSlugAvailabilityPresenter = declarePresenter(
  publicMcpServerSlugAvailabilityType,
  {
    mt_2025_01_01_dashboard: dashboardPublicMcpServerSlugAvailabilityPresenter,
    mt_2026_01_01_magnetar: dashboardPublicMcpServerSlugAvailabilityPresenter
  }
);

export let providerAuthConfigPresenter = declarePresenter(providerAuthConfigType, {
  mt_2025_01_01_dashboard: dashboardProviderAuthConfigPresenter,
  mt_2026_01_01_magnetar: v1ProviderAuthConfigPresenter
});

export let providerAuthConfigEventPresenter = declarePresenter(providerAuthConfigEventType, {
  mt_2025_01_01_dashboard: v1ProviderAuthConfigEventPresenter,
  mt_2026_01_01_magnetar: v1ProviderAuthConfigEventPresenter
});

export let providerAuthConfigErrorPresenter = declarePresenter(providerAuthConfigErrorType, {
  mt_2025_01_01_dashboard: v1ProviderAuthConfigErrorPresenter,
  mt_2026_01_01_magnetar: v1ProviderAuthConfigErrorPresenter
});

export let providerAuthConfigErrorGroupPresenter = declarePresenter(
  providerAuthConfigErrorGroupType,
  {
    mt_2025_01_01_dashboard: v1ProviderAuthConfigErrorGroupPresenter,
    mt_2026_01_01_magnetar: v1ProviderAuthConfigErrorGroupPresenter
  }
);

export let providerAuthCredentialsPresenter = declarePresenter(providerAuthCredentialsType, {
  mt_2025_01_01_dashboard: v1ProviderAuthCredentialsPresenter,
  mt_2026_01_01_magnetar: v1ProviderAuthCredentialsPresenter
});

export let integrationPresenter = declarePresenter(integrationType, {
  mt_2025_01_01_dashboard: dashboardIntegrationPresenter,
  mt_2026_01_01_magnetar: v1IntegrationPresenter
});

export let integrationProviderPresenter = declarePresenter(integrationProviderType, {
  mt_2025_01_01_dashboard: dashboardIntegrationProviderPresenter,
  mt_2026_01_01_magnetar: v1IntegrationProviderPresenter
});

export let integrationInstancePresenter = declarePresenter(integrationInstanceType, {
  mt_2025_01_01_dashboard: dashboardIntegrationInstancePresenter,
  mt_2026_01_01_magnetar: v1IntegrationInstancePresenter
});

export let integrationSetupSessionPresenter = declarePresenter(integrationSetupSessionType, {
  mt_2025_01_01_dashboard: dashboardIntegrationSetupSessionPresenter,
  mt_2026_01_01_magnetar: v1IntegrationSetupSessionPresenter
});

export let integrationInstanceProviderPresenter = declarePresenter(
  integrationInstanceProviderType,
  {
    mt_2025_01_01_dashboard: dashboardIntegrationInstanceProviderPresenter,
    mt_2026_01_01_magnetar: v1IntegrationInstanceProviderPresenter
  }
);

export let integrationInstanceGroupPresenter = declarePresenter(integrationInstanceGroupType, {
  mt_2025_01_01_dashboard: dashboardIntegrationInstanceGroupPresenter,
  mt_2026_01_01_magnetar: v1IntegrationInstanceGroupPresenter
});

export let integrationInstanceGroupProviderPresenter = declarePresenter(
  integrationInstanceGroupProviderType,
  {
    mt_2025_01_01_dashboard: dashboardIntegrationInstanceGroupProviderPresenter,
    mt_2026_01_01_magnetar: v1IntegrationInstanceGroupProviderPresenter
  }
);

export let providerSetupSessionPresenter = declarePresenter(providerSetupSessionType, {
  mt_2025_01_01_dashboard: dashboardSetupSessionPresenter,
  mt_2026_01_01_magnetar: v1SetupSessionPresenter,
  mt_2026_04_01_consumer: v1SetupSessionPresenter
});

export let providerSetupSessionEmailPresenter = declarePresenter(
  providerSetupSessionEmailType,
  {
    mt_2025_01_01_dashboard: dashboardSetupSessionEmailPresenter,
    mt_2026_01_01_magnetar: v1SetupSessionEmailPresenter,
    mt_2026_04_01_consumer: v1SetupSessionEmailPresenter
  }
);

export let providerAuthImportPresenter = declarePresenter(providerAuthImportType, {
  mt_2025_01_01_dashboard: v1ProviderAuthImportPresenter,
  mt_2026_01_01_magnetar: v1ProviderAuthImportPresenter
});

export let providerAuthExportPresenter = declarePresenter(providerAuthExportType, {
  mt_2025_01_01_dashboard: v1ProviderAuthExportPresenter,
  mt_2026_01_01_magnetar: v1ProviderAuthExportPresenter
});

export let sessionTemplatePresenter = declarePresenter(sessionTemplateType, {
  mt_2025_01_01_dashboard: v1SessionTemplatePresenter,
  mt_2026_01_01_magnetar: v1SessionTemplatePresenter
});

export let sessionTemplateProviderPresenter = declarePresenter(sessionTemplateProviderType, {
  mt_2025_01_01_dashboard: v1SessionTemplateProviderPresenter,
  mt_2026_01_01_magnetar: v1SessionTemplateProviderPresenter
});

export let skillPresenter = declarePresenter(skillType, {
  mt_2025_01_01_dashboard: v1SkillPresenter,
  mt_2026_01_01_magnetar: v1SkillPresenter
});

export let integrationInternetGatewayPresenter = declarePresenter(
  integrationInternetGatewayType,
  {
    mt_2025_01_01_dashboard: v1IntegrationInternetGatewayPresenter,
    mt_2026_01_01_magnetar: v1IntegrationInternetGatewayPresenter
  }
);

export let integrationInternetGatewayNetworkLogsPresenter = declarePresenter(
  integrationInternetGatewayNetworkLogsType,
  {
    mt_2025_01_01_dashboard: v1IntegrationInternetGatewayNetworkLogsPresenter,
    mt_2026_01_01_magnetar: v1IntegrationInternetGatewayNetworkLogsPresenter
  }
);

export let ownershipAccessPresenter = declarePresenter(ownershipAccessType, {
  mt_2025_01_01_dashboard: v1OwnershipAccessPresenter,
  mt_2026_01_01_magnetar: v1OwnershipAccessPresenter
});

export let resourceCountsPresenter = declarePresenter(resourceCountsType, {
  mt_2025_01_01_dashboard: v1ResourceCountsPresenter,
  mt_2026_01_01_magnetar: v1ResourceCountsPresenter
});

export let integrationEnclavePresenter = declarePresenter(integrationEnclaveType, {
  mt_2025_01_01_dashboard: v1IntegrationEnclavePresenter,
  mt_2026_01_01_magnetar: v1IntegrationEnclavePresenter
});

export let firewallPresenter = declarePresenter(firewallType, {
  mt_2025_01_01_dashboard: v1FirewallPresenter,
  mt_2026_01_01_magnetar: v1FirewallPresenter
});

export let integrationFirewallAssignmentPresenter = declarePresenter(
  integrationFirewallAssignmentType,
  {
    mt_2025_01_01_dashboard: v1IntegrationFirewallAssignmentPresenter,
    mt_2026_01_01_magnetar: v1IntegrationFirewallAssignmentPresenter
  }
);

export let networkPolicyPresenter = declarePresenter(networkPolicyType, {
  mt_2025_01_01_dashboard: dashboardNetworkPolicyPresenter,
  mt_2026_01_01_magnetar: v1NetworkPolicyPresenter
});

export let networkPolicyRulePresenter = declarePresenter(networkPolicyRuleType, {
  mt_2025_01_01_dashboard: v1NetworkPolicyRulePresenter,
  mt_2026_01_01_magnetar: v1NetworkPolicyRulePresenter
});

export let skillGroupPresenter = declarePresenter(skillGroupType, {
  mt_2025_01_01_dashboard: v1SkillGroupPresenter,
  mt_2026_01_01_magnetar: v1SkillGroupPresenter
});

export let skillGroupItemPresenter = declarePresenter(skillGroupItemType, {
  mt_2025_01_01_dashboard: v1SkillGroupItemPresenter,
  mt_2026_01_01_magnetar: v1SkillGroupItemPresenter
});

export let skillItemPresenter = declarePresenter(skillItemType, {
  mt_2025_01_01_dashboard: v1SkillItemPresenter,
  mt_2026_01_01_magnetar: v1SkillItemPresenter
});

export let skillTemplatePresenter = declarePresenter(skillTemplateType, {
  mt_2025_01_01_dashboard: v1SkillTemplatePresenter,
  mt_2026_01_01_magnetar: v1SkillTemplatePresenter
});

export let skillTemplateItemPresenter = declarePresenter(skillTemplateItemType, {
  mt_2025_01_01_dashboard: v1SkillTemplateItemPresenter,
  mt_2026_01_01_magnetar: v1SkillTemplateItemPresenter
});

export let sessionProviderPresenter = declarePresenter(sessionProviderType, {
  mt_2025_01_01_dashboard: v1SessionProviderPresenter,
  mt_2026_01_01_magnetar: v1SessionProviderPresenter
});

export let sessionParticipantPresenter = declarePresenter(sessionParticipantType, {
  mt_2025_01_01_dashboard: v1SessionParticipantPresenter,
  mt_2026_01_01_magnetar: v1SessionParticipantPresenter
});

export let subspaceSessionErrorPresenter = declarePresenter(sessionErrorType, {
  mt_2025_01_01_dashboard: v1SessionErrorPresenter,
  mt_2026_01_01_magnetar: v1SessionErrorPresenter
});

export let subspaceSessionErrorGroupPresenter = declarePresenter(sessionErrorGroupType, {
  mt_2025_01_01_dashboard: v1SessionErrorGroupPresenter,
  mt_2026_01_01_magnetar: v1SessionErrorGroupPresenter
});

export let subspaceProviderIssuePresenter = declarePresenter(providerIssueType, {
  mt_2025_01_01_dashboard: v1ProviderIssuePresenter,
  mt_2026_01_01_magnetar: v1ProviderIssuePresenter
});

export let subspaceProviderRunPresenter = declarePresenter(providerRunType, {
  mt_2025_01_01_dashboard: v1ProviderRunPresenter,
  mt_2026_01_01_magnetar: v1ProviderRunPresenter
});

// Provider Session presenter (Magnetar only - uses provider_deployments instead of server_deployments)
export let providerSessionPresenter = declarePresenter(providerSessionType, {
  mt_2025_01_01_dashboard: v1SessionPresenter,
  mt_2026_01_01_magnetar: v1SessionPresenter
});

export let subspaceSessionMessagePresenter = declarePresenter(sessionMessageType, {
  mt_2025_01_01_dashboard: dashboardSubspaceSessionMessagePresenter,
  mt_2026_01_01_magnetar: v1SubspaceSessionMessagePresenter
});

export let subspaceSessionConnectionPresenter = declarePresenter(sessionConnectionType, {
  mt_2025_01_01_dashboard: v1SessionConnectionPresenter,
  mt_2026_01_01_magnetar: v1SessionConnectionPresenter,
  mt_2026_04_01_consumer: v1SessionConnectionPresenter
});

export let subspaceSessionEventPresenter = declarePresenter(sessionEventType, {
  mt_2025_01_01_dashboard: dashboardSubspaceSessionEventPresenter,
  mt_2026_01_01_magnetar: v1SubspaceSessionEventPresenter
});

export let providerRunLogsPresenter = declarePresenter(providerRunLogsType, {
  mt_2025_01_01_dashboard: v1ProviderRunLogsPresenter,
  mt_2026_01_01_magnetar: v1ProviderRunLogsPresenter
});

export let providerInvocationPresenter = declarePresenter(providerInvocationType, {
  mt_2025_01_01_dashboard: v1ProviderInvocationPresenter,
  mt_2026_01_01_magnetar: v1ProviderInvocationPresenter
});

export let providerInvocationsPresenter = declarePresenter(providerInvocationsType, {
  mt_2025_01_01_dashboard: v1ProviderInvocationsPresenter,
  mt_2026_01_01_magnetar: v1ProviderInvocationsPresenter
});

export let configSchemaPresenter = declarePresenter(configSchemaType, {
  mt_2025_01_01_dashboard: v1ProviderConfigSchemaPresenter,
  mt_2026_01_01_magnetar: v1ProviderConfigSchemaPresenter
});

export let authImportSchemaPresenter = declarePresenter(authImportSchemaType, {
  mt_2025_01_01_dashboard: v1ProviderAuthImportSchemaPresenter,
  mt_2026_01_01_magnetar: v1ProviderAuthImportSchemaPresenter
});

export let authConfigSchemaPresenter = declarePresenter(authConfigSchemaType, {
  mt_2025_01_01_dashboard: v1ProviderAuthConfigSchemaPresenter,
  mt_2026_01_01_magnetar: v1ProviderAuthConfigSchemaPresenter
});

export let bucketEditorTokenPresenter = declarePresenter(bucketEditorTokenType, {
  mt_2025_01_01_dashboard: v1BucketEditorTokenPresenter,
  mt_2026_01_01_magnetar: v1BucketEditorTokenPresenter
});

export let subspaceCustomProviderPresenter = declarePresenter(customProviderType, {
  mt_2025_01_01_dashboard: dashboardCustomProviderPresenter,
  mt_2026_01_01_magnetar: v1CustomProviderPresenter
});

export let subspaceCustomProviderEnvPresenter = declarePresenter(customProviderEnvType, {
  mt_2025_01_01_dashboard: v1CustomProviderEnvPresenter,
  mt_2026_01_01_magnetar: v1CustomProviderEnvPresenter
});

export let subspaceCustomProviderVersionPresenter = declarePresenter(
  customProviderVersionType,
  {
    mt_2025_01_01_dashboard: v1CustomProviderVersionPresenter,
    mt_2026_01_01_magnetar: v1CustomProviderVersionPresenter
  }
);

export let subspaceCustomProviderDeploymentPresenter = declarePresenter(
  customProviderDeploymentType,
  {
    mt_2025_01_01_dashboard: dashboardCustomProviderDeploymentPresenter,
    mt_2026_01_01_magnetar: v1CustomProviderDeploymentPresenter
  }
);

export let subspaceCustomProviderDeploymentLogsPresenter = declarePresenter(
  customProviderDeploymentLogsType,
  {
    mt_2025_01_01_dashboard: v1CustomProviderDeploymentLogsPresenter,
    mt_2026_01_01_magnetar: v1CustomProviderDeploymentLogsPresenter
  }
);

export let subspaceCustomProviderCommitPresenter = declarePresenter(customProviderCommitType, {
  mt_2025_01_01_dashboard: v1CustomProviderCommitPresenter,
  mt_2026_01_01_magnetar: v1CustomProviderCommitPresenter
});

export let subspaceCustomProviderEnvironmentPresenter = declarePresenter(
  customProviderEnvironmentType,
  {
    mt_2025_01_01_dashboard: v1CustomProviderEnvironmentPresenter,
    mt_2026_01_01_magnetar: v1CustomProviderEnvironmentPresenter
  }
);

export let toolCallPresenter = declarePresenter(toolCallType, {
  mt_2025_01_01_dashboard: dashboardProviderToolCallPresenter,
  mt_2026_01_01_magnetar: v1ProviderToolCallPresenter,
  mt_2026_04_01_consumer: v1ProviderToolCallPresenter
});

export let scmConnectionPresenter = declarePresenter(scmConnectionType, {
  mt_2025_01_01_dashboard: v1ScmConnectionPresenter,
  mt_2026_01_01_magnetar: v1ScmConnectionPresenter
});

export let scmConnectionSetupPresenter = declarePresenter(scmConnectionSetupType, {
  mt_2025_01_01_dashboard: v1ScmConnectionSetupPresenter,
  mt_2026_01_01_magnetar: v1ScmConnectionSetupPresenter
});

export let scmRepoPresenter = declarePresenter(scmRepoType, {
  mt_2025_01_01_dashboard: v1ScmRepoPresenter,
  mt_2026_01_01_magnetar: v1ScmRepoPresenter
});

export let scmRepoPreviewPresenter = declarePresenter(scmRepoPreviewType, {
  mt_2025_01_01_dashboard: v1ScmRepoPreviewPresenter,
  mt_2026_01_01_magnetar: v1ScmRepoPreviewPresenter
});

export let scmAccountPreviewPresenter = declarePresenter(scmAccountPreviewType, {
  mt_2025_01_01_dashboard: v1ScmAccountPreviewPresenter,
  mt_2026_01_01_magnetar: v1ScmAccountPreviewPresenter
});

export let scmProviderPresenter = declarePresenter(scmProviderType, {
  mt_2025_01_01_dashboard: v1ScmProviderPresenter,
  mt_2026_01_01_magnetar: v1ScmProviderPresenter
});

export let scmProviderSetupPresenter = declarePresenter(scmProviderSetupType, {
  mt_2025_01_01_dashboard: v1ScmProviderSetupPresenter,
  mt_2026_01_01_magnetar: v1ScmProviderSetupPresenter
});

export let sandboxRegionPresenter = declarePresenter(sandboxRegionType, {
  mt_2025_01_01_dashboard: v1SandboxRegionPresenter,
  mt_2026_01_01_magnetar: v1SandboxRegionPresenter
});

export let sandboxSpecPresenter = declarePresenter(sandboxSpecType, {
  mt_2025_01_01_dashboard: v1SandboxSpecPresenter,
  mt_2026_01_01_magnetar: v1SandboxSpecPresenter
});

export let sandboxMachinePresenter = declarePresenter(sandboxMachineType, {
  mt_2025_01_01_dashboard: v1SandboxMachinePresenter,
  mt_2026_01_01_magnetar: v1SandboxMachinePresenter
});

export let sandboxMachineInstancePresenter = declarePresenter(sandboxMachineInstanceType, {
  mt_2025_01_01_dashboard: v1SandboxMachineInstancePresenter,
  mt_2026_01_01_magnetar: v1SandboxMachineInstancePresenter
});

export let sandboxMachineOperationPresenter = declarePresenter(sandboxMachineOperationType, {
  mt_2025_01_01_dashboard: v1SandboxMachineOperationPresenter,
  mt_2026_01_01_magnetar: v1SandboxMachineOperationPresenter
});

export let sandboxMachineEventPresenter = declarePresenter(sandboxMachineEventType, {
  mt_2025_01_01_dashboard: v1SandboxMachineEventPresenter,
  mt_2026_01_01_magnetar: v1SandboxMachineEventPresenter
});

export let sandboxMachineErrorPresenter = declarePresenter(sandboxMachineErrorType, {
  mt_2025_01_01_dashboard: v1SandboxMachineErrorPresenter,
  mt_2026_01_01_magnetar: v1SandboxMachineErrorPresenter
});

export let sandboxMachineUsagePresenter = declarePresenter(sandboxMachineUsageType, {
  mt_2025_01_01_dashboard: v1SandboxMachineUsagePresenter,
  mt_2026_01_01_magnetar: v1SandboxMachineUsagePresenter
});

export let sandboxMachineUsageTimelinePresenter = declarePresenter(
  sandboxMachineUsageTimelineType,
  {
    mt_2025_01_01_dashboard: v1SandboxMachineUsageTimelinePresenter,
    mt_2026_01_01_magnetar: v1SandboxMachineUsageTimelinePresenter
  }
);

export let sandboxMachineUsageSummaryPresenter = declarePresenter(
  sandboxMachineUsageSummaryType,
  {
    mt_2025_01_01_dashboard: v1SandboxMachineUsageSummaryPresenter,
    mt_2026_01_01_magnetar: v1SandboxMachineUsageSummaryPresenter
  }
);

export let sandboxMachineAccessPresenter = declarePresenter(sandboxMachineAccessType, {
  mt_2025_01_01_dashboard: v1SandboxMachineAccessPresenter,
  mt_2026_01_01_magnetar: v1SandboxMachineAccessPresenter
});

export let sandboxMachineExecResultPresenter = declarePresenter(sandboxMachineExecResultType, {
  mt_2025_01_01_dashboard: v1SandboxMachineExecResultPresenter,
  mt_2026_01_01_magnetar: v1SandboxMachineExecResultPresenter
});

export let sandboxDiskPresenter = declarePresenter(sandboxDiskType, {
  mt_2025_01_01_dashboard: v1SandboxDiskPresenter,
  mt_2026_01_01_magnetar: v1SandboxDiskPresenter
});

export let sandboxDiskMountPresenter = declarePresenter(sandboxDiskMountType, {
  mt_2025_01_01_dashboard: v1SandboxDiskMountPresenter,
  mt_2026_01_01_magnetar: v1SandboxDiskMountPresenter
});

export let sandboxDiskResizePresenter = declarePresenter(sandboxDiskResizeType, {
  mt_2025_01_01_dashboard: v1SandboxDiskResizePresenter,
  mt_2026_01_01_magnetar: v1SandboxDiskResizePresenter
});

export let sandboxImagePresenter = declarePresenter(sandboxImageType, {
  mt_2025_01_01_dashboard: v1SandboxImagePresenter,
  mt_2026_01_01_magnetar: v1SandboxImagePresenter
});

export let sandboxImageVersionPresenter = declarePresenter(sandboxImageVersionType, {
  mt_2025_01_01_dashboard: v1SandboxImageVersionPresenter,
  mt_2026_01_01_magnetar: v1SandboxImageVersionPresenter
});

export let sandboxImageBuildPresenter = declarePresenter(sandboxImageBuildType, {
  mt_2025_01_01_dashboard: v1SandboxImageBuildPresenter,
  mt_2026_01_01_magnetar: v1SandboxImageBuildPresenter
});

export let sandboxLogLinesPresenter = declarePresenter(sandboxLogLinesType, {
  mt_2025_01_01_dashboard: v1SandboxLogLinesPresenter,
  mt_2026_01_01_magnetar: v1SandboxLogLinesPresenter
});

export let aiGatewayConfigPresenter = declarePresenter(aiGatewayConfigType, {
  mt_2025_01_01_dashboard: v1AiGatewayConfigPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayConfigPresenter
});

export let aiGatewayTokenPresenter = declarePresenter(aiGatewayTokenType, {
  mt_2025_01_01_dashboard: v1AiGatewayTokenPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayTokenPresenter
});

export let aiGatewayRulesetPresenter = declarePresenter(aiGatewayRulesetType, {
  mt_2025_01_01_dashboard: v1AiGatewayRulesetPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayRulesetPresenter
});

export let aiGatewayRulesetAssignmentPresenter = declarePresenter(
  aiGatewayRulesetAssignmentType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayRulesetAssignmentPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayRulesetAssignmentPresenter
  }
);

export let aiGatewayEffectiveRulesPresenter = declarePresenter(aiGatewayEffectiveRulesType, {
  mt_2025_01_01_dashboard: v1AiGatewayEffectiveRulesPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayEffectiveRulesPresenter
});

export let aiGatewayLimitPresenter = declarePresenter(aiGatewayLimitType, {
  mt_2025_01_01_dashboard: v1AiGatewayLimitPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayLimitPresenter
});

export let aiGatewayModelAccessRulePresenter = declarePresenter(aiGatewayModelAccessRuleType, {
  mt_2025_01_01_dashboard: v1AiGatewayModelAccessRulePresenter,
  mt_2026_01_01_magnetar: v1AiGatewayModelAccessRulePresenter
});

export let aiGatewayModelAccessRuleBatchPresenter = declarePresenter(
  aiGatewayModelAccessRuleBatchType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayModelAccessRuleBatchPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayModelAccessRuleBatchPresenter
  }
);

export let aiGatewayModelAccessPolicyPresenter = declarePresenter(
  aiGatewayModelAccessPolicyType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayModelAccessPolicyPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayModelAccessPolicyPresenter
  }
);

export let aiGatewayModelAccessRuleDeletionPresenter = declarePresenter(
  aiGatewayModelAccessRuleDeletionType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayModelAccessRuleDeletionPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayModelAccessRuleDeletionPresenter
  }
);

export let aiGatewayModelAccessTargetSearchPresenter = declarePresenter(
  aiGatewayModelAccessTargetSearchType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayModelAccessTargetSearchPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayModelAccessTargetSearchPresenter
  }
);

export let aiGatewayModelAccessEvaluationPresenter = declarePresenter(
  aiGatewayModelAccessEvaluationType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayModelAccessEvaluationPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayModelAccessEvaluationPresenter
  }
);

export let aiGatewayLimitAlertPresenter = declarePresenter(aiGatewayLimitAlertType, {
  mt_2025_01_01_dashboard: v1AiGatewayLimitAlertPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayLimitAlertPresenter
});

export let aiGatewayLimitAlertTriggerPresenter = declarePresenter(
  aiGatewayLimitAlertTriggerType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayLimitAlertTriggerPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayLimitAlertTriggerPresenter
  }
);

export let aiGatewayAlertRecipientPresenter = declarePresenter(aiGatewayAlertRecipientType, {
  mt_2025_01_01_dashboard: v1AiGatewayAlertRecipientPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayAlertRecipientPresenter
});

export let aiGatewayProviderConnectionPresenter = declarePresenter(
  aiGatewayProviderConnectionType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayProviderConnectionPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayProviderConnectionPresenter
  }
);

export let aiGatewayVirtualModelPresenter = declarePresenter(aiGatewayVirtualModelType, {
  mt_2025_01_01_dashboard: v1AiGatewayVirtualModelPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayVirtualModelPresenter
});

export let aiGatewayVirtualModelVersionPresenter = declarePresenter(
  aiGatewayVirtualModelVersionType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayVirtualModelVersionPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayVirtualModelVersionPresenter
  }
);

export let aiGatewayVirtualModelTemplatePresenter = declarePresenter(
  aiGatewayVirtualModelTemplateType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayVirtualModelTemplatePresenter,
    mt_2026_01_01_magnetar: v1AiGatewayVirtualModelTemplatePresenter
  }
);

export let aiGatewayVirtualModelTestPresenter = declarePresenter(
  aiGatewayVirtualModelTestType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayVirtualModelTestPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayVirtualModelTestPresenter
  }
);

export let aiGatewayVirtualModelValidationPresenter = declarePresenter(
  aiGatewayVirtualModelValidationType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayVirtualModelValidationPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayVirtualModelValidationPresenter
  }
);

export let aiGatewayVirtualModelReplayPresenter = declarePresenter(
  aiGatewayVirtualModelReplayType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayVirtualModelReplayPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayVirtualModelReplayPresenter
  }
);

export let aiGatewayVirtualModelInsightsPresenter = declarePresenter(
  aiGatewayVirtualModelInsightsType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayVirtualModelInsightsPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayVirtualModelInsightsPresenter
  }
);

export let aiGatewayLabPresenter = declarePresenter(aiGatewayLabType, {
  mt_2025_01_01_dashboard: v1AiGatewayLabPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayLabPresenter
});

export let aiGatewayProviderPresenter = declarePresenter(aiGatewayProviderType, {
  mt_2025_01_01_dashboard: v1AiGatewayProviderPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayProviderPresenter
});

export let aiGatewayModelPresenter = declarePresenter(aiGatewayModelType, {
  mt_2025_01_01_dashboard: v1AiGatewayModelPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayModelPresenter
});

export let aiGatewayModelOfferingPresenter = declarePresenter(aiGatewayModelOfferingType, {
  mt_2025_01_01_dashboard: v1AiGatewayModelOfferingPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayModelOfferingPresenter
});

export let aiGatewayModelResolutionPresenter = declarePresenter(aiGatewayModelResolutionType, {
  mt_2025_01_01_dashboard: v1AiGatewayModelResolutionPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayModelResolutionPresenter
});

export let aiGatewayRoutePreviewPresenter = declarePresenter(aiGatewayRoutePreviewType, {
  mt_2025_01_01_dashboard: v1AiGatewayRoutePreviewPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayRoutePreviewPresenter
});

export let aiGatewayInferenceLogPresenter = declarePresenter(aiGatewayInferenceLogType, {
  mt_2025_01_01_dashboard: v1AiGatewayInferenceLogPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayInferenceLogPresenter
});

export let aiGatewayUsageTimelinePresenter = declarePresenter(aiGatewayUsageTimelineType, {
  mt_2025_01_01_dashboard: v1AiGatewayUsageTimelinePresenter,
  mt_2026_01_01_magnetar: v1AiGatewayUsageTimelinePresenter
});

export let aiGatewayPlaygroundSessionPresenter = declarePresenter(
  aiGatewayPlaygroundSessionType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayPlaygroundSessionPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayPlaygroundSessionPresenter
  }
);

export let aiGatewayUsageBreakdownPresenter = declarePresenter(aiGatewayUsageBreakdownType, {
  mt_2025_01_01_dashboard: v1AiGatewayUsageBreakdownPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayUsageBreakdownPresenter
});

export let aiGatewayExportPresenter = declarePresenter(aiGatewayExportType, {
  mt_2025_01_01_dashboard: v1AiGatewayExportPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayExportPresenter
});

export let aiGatewayResponseCachePurgePresenter = declarePresenter(
  aiGatewayResponseCachePurgeType,
  {
    mt_2025_01_01_dashboard: v1AiGatewayResponseCachePurgePresenter,
    mt_2026_01_01_magnetar: v1AiGatewayResponseCachePurgePresenter
  }
);

export let aiGatewayGuardrailTestPresenter = declarePresenter(aiGatewayGuardrailTestType, {
  mt_2025_01_01_dashboard: v1AiGatewayGuardrailTestPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayGuardrailTestPresenter
});

export let aiGatewayLogDrainPresenter = declarePresenter(aiGatewayLogDrainType, {
  mt_2025_01_01_dashboard: v1AiGatewayLogDrainPresenter,
  mt_2026_01_01_magnetar: v1AiGatewayLogDrainPresenter
});

export let telemetryExportDestinationPresenter = declarePresenter(
  telemetryExportDestinationType,
  {
    mt_2025_01_01_dashboard: v1TelemetryExportDestinationPresenter,
    mt_2026_01_01_magnetar: v1TelemetryExportDestinationPresenter
  }
);

export let telemetryExportDestinationTestPresenter = declarePresenter(
  telemetryExportDestinationTestType,
  {
    mt_2025_01_01_dashboard: v1TelemetryExportDestinationTestPresenter,
    mt_2026_01_01_magnetar: v1TelemetryExportDestinationTestPresenter
  }
);

export let telemetryExportSourcePresenter = declarePresenter(telemetryExportSourceType, {
  mt_2025_01_01_dashboard: v1TelemetryExportSourcePresenter,
  mt_2026_01_01_magnetar: v1TelemetryExportSourcePresenter
});

export let telemetryExportEventPresenter = declarePresenter(telemetryExportEventType, {
  mt_2025_01_01_dashboard: v1TelemetryExportEventPresenter,
  mt_2026_01_01_magnetar: v1TelemetryExportEventPresenter
});
