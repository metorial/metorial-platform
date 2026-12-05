import { resourceSet } from '../../_lib/resource';
import {
  accessPolicyAssignmentResource,
  accessPolicyResource,
  accessRoleResource
} from './access';
import { organizationActorResource } from './actor';
import { organizationClaimResource } from './claim';
import {
  organizationBetaResource,
  organizationFlagCohortResource,
  organizationFlagOverrideResource
} from './flag';
import { organizationInviteResource } from './invite';
import { organizationMemberResource } from './member';
import {
  projectAiAnalysisConfigurationResource,
  projectAuthConfigConfigurationResource,
  projectBrandResource,
  projectDataRetentionConfigurationResource,
  projectResourceOwnershipConfigurationResource,
  projectIntegrationNamingConfigurationResource,
  projectReducedSubprocessorsConfigurationResource,
  projectRetentionResource,
  projectSessionlessMcpConfigurationResource,
  projectSkillSyncConfigurationResource,
  projectToolCallingConfigurationResource,
  projectWorkforceConfigurationResource
} from './projectSettings';
import { auditLogStreamResource } from './auditLogStream';
import { auditLogRetentionResource } from './auditLogRetention';
import { eventDeliveryResource } from './eventDelivery';
import {
  eventDestinationListenerResource,
  eventDestinationResource
} from './eventDestination';
import {
  telemetryExportDestinationResource,
  telemetryExportResource,
  telemetryExportSourceResource
} from './telemetryExport';
import { teamMemberResource, teamResource } from './team';

export let organizationResources = resourceSet({
  organization_actor: organizationActorResource,
  organization_member: organizationMemberResource,
  organization_invite: organizationInviteResource,
  organization_claim: organizationClaimResource,
  organization_flag_override: organizationFlagOverrideResource,
  organization_beta: organizationBetaResource,
  organization_flag_cohort: organizationFlagCohortResource,
  audit_log_stream: auditLogStreamResource,
  audit_log_retention: auditLogRetentionResource,
  telemetry_export: telemetryExportResource,
  telemetry_export_destination: telemetryExportDestinationResource,
  telemetry_export_source: telemetryExportSourceResource,
  event_destination: eventDestinationResource,
  event_destination_listener: eventDestinationListenerResource,
  event_delivery: eventDeliveryResource,
  team: teamResource,
  team_member: teamMemberResource,
  access_role: accessRoleResource,
  access_policy: accessPolicyResource,
  access_policy_assignment: accessPolicyAssignmentResource,
  project_brand: projectBrandResource,
  project_retention: projectRetentionResource,
  project_auth_config_configuration: projectAuthConfigConfigurationResource,
  project_integration_naming_configuration: projectIntegrationNamingConfigurationResource,
  project_skill_sync_configuration: projectSkillSyncConfigurationResource,
  project_reduced_subprocessors_configuration:
    projectReducedSubprocessorsConfigurationResource,
  project_ai_analysis_configuration: projectAiAnalysisConfigurationResource,
  project_resource_ownership_configuration: projectResourceOwnershipConfigurationResource,
  project_tool_calling_configuration: projectToolCallingConfigurationResource,
  project_sessionless_mcp_configuration: projectSessionlessMcpConfigurationResource,
  project_data_retention_configuration: projectDataRetentionConfigurationResource,
  project_workforce_configuration: projectWorkforceConfigurationResource
});
