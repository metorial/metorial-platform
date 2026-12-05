import { MachineAccess, Organization, Project, User } from '@metorial/db';
import { isAiReviewConfigured } from '@metorial/shared-settings';

export type DisabledFlag = {
  enabled: false;
  reason: string;
};

export type FlagValue = boolean | DisabledFlag;

export let aiReviewThoroughnessLevels = ['basic', 'standard', 'deep'] as const;
export type AiReviewThoroughness = (typeof aiReviewThoroughnessLevels)[number];

export type Flags = {
  'test-flag': FlagValue;

  'metorial-gateway-enabled': FlagValue;
  'custom-providers-enabled': FlagValue;
  'magic-mcp-enabled': FlagValue;
  'callbacks-enabled': FlagValue;
  'chat-enabled': FlagValue;
  'webhooks-enabled': FlagValue;
  'identity-management': FlagValue;
  'portals-access': FlagValue;
  'skills-enabled': FlagValue;
  'assistant-enabled': FlagValue;
  'ai-available': FlagValue;
  'ai-reviews-available': FlagValue;
  'advanced-security-management-enabled': FlagValue;
  'key-providers-gcp-kms-enabled': FlagValue;
  'key-providers-azure-key-vault-enabled': FlagValue;
  'networking-enabled': FlagValue;
  'sandbox-enabled': FlagValue;
  'ai-gateway-enabled': FlagValue;
  'ai-gateway-exports': FlagValue;
  'ai-gateway-caching': FlagValue;
  'ai-gateway-guardrails': FlagValue;
  'ai-gateway-log-drains': FlagValue;
  'security-reviews-enabled': FlagValue;
  'public-mcp-servers-enabled': FlagValue;
  'devices-enabled': FlagValue;
  'ai-tool-detection-enabled': FlagValue;
  'agent-tracking-enabled': FlagValue;
  outposts: FlagValue;

  'skills-manifest-sync': FlagValue;
  'telemetry-export-migrate': FlagValue;
  'telemetry-export': FlagValue;

  'paid-integrations': FlagValue;
  'paid-integration-runtime': FlagValue;
  'paid-oauth-import': FlagValue;
  'paid-oauth-export': FlagValue;
  'paid-callbacks': FlagValue;
  'paid-custom-providers': FlagValue;
  'paid-custom-docker-providers': FlagValue;
  'paid-identity': FlagValue;
  'paid-advanced-security': FlagValue;
  'paid-advanced-roles': FlagValue;
  'paid-audit-logs': FlagValue;
  'paid-audit-log-streams': FlagValue;
  'paid-project-reduced-data-retention': FlagValue;
  'paid-magic-mcp-groups': FlagValue;
  'paid-sso-tenants': FlagValue;
  'paid-portals': FlagValue;
  'paid-key-providers': FlagValue;
  'paid-networking': FlagValue;
  'paid-network-ip-access': FlagValue;
  'paid-sandboxes': FlagValue;
  'paid-ai-gateway': FlagValue;
  'paid-advanced-org-management': FlagValue;
  'paid-ai-reviews': FlagValue;
  'paid-protoguard': FlagValue;

  'ai-review-thoroughness': AiReviewThoroughness;

  'sandbox-builder-memory-mib': number;
  'sandbox-max-memory-gib': number;
  'sandbox-max-vcpus': number;
};

export type BooleanFlagKey = {
  [K in keyof Flags]: Flags[K] extends FlagValue ? K : never;
}[keyof Flags];

export let disabledFlag = (reason: string): DisabledFlag => ({ enabled: false, reason });

export let isFlagEnabled = (flag: FlagValue) => flag === true;

export let getFlagDisabledReason = (flag: FlagValue) =>
  typeof flag == 'object' ? flag.reason : undefined;

export let defaultFlags: Flags = {
  'test-flag': false,

  'metorial-gateway-enabled': false,
  'custom-providers-enabled': false,
  'magic-mcp-enabled': false,
  'callbacks-enabled': false,
  'chat-enabled': false,
  'webhooks-enabled': false,
  'portals-access': false,
  'identity-management': false,
  'skills-enabled': false,
  'assistant-enabled': false,
  'ai-available': false,
  'ai-reviews-available': false,
  'advanced-security-management-enabled': false,
  'key-providers-gcp-kms-enabled': false,
  'key-providers-azure-key-vault-enabled': false,
  'networking-enabled': false,
  'sandbox-enabled': false,
  'ai-gateway-enabled': false,
  'ai-gateway-exports': false,
  'ai-gateway-caching': false,
  'ai-gateway-guardrails': false,
  'ai-gateway-log-drains': false,
  'security-reviews-enabled': false,
  'public-mcp-servers-enabled': false,
  'devices-enabled': false,
  'ai-tool-detection-enabled': false,
  'agent-tracking-enabled': false,
  outposts: false,

  'skills-manifest-sync': false,
  'telemetry-export-migrate': false,
  'telemetry-export': false,

  'paid-integrations': true,
  'paid-integration-runtime': true,
  'paid-oauth-import': true,
  'paid-oauth-export': true,
  'paid-callbacks': true,
  'paid-custom-providers': true,
  'paid-custom-docker-providers': true,
  'paid-identity': true,
  'paid-advanced-security': true,
  'paid-advanced-roles': true,
  'paid-audit-logs': true,
  'paid-audit-log-streams': true,
  'paid-project-reduced-data-retention': true,
  'paid-magic-mcp-groups': true,
  'paid-sso-tenants': true,
  'paid-portals': true,
  'paid-key-providers': true,
  'paid-networking': true,
  'paid-network-ip-access': true,
  'paid-sandboxes': true,
  'paid-ai-gateway': true,
  'paid-advanced-org-management': true,
  'paid-ai-reviews': true,
  'paid-protoguard': true,

  'ai-review-thoroughness': 'standard',

  'sandbox-builder-memory-mib': 8192,
  'sandbox-max-memory-gib': 32,
  'sandbox-max-vcpus': 16
};

export type FlagProviderParams = {
  organization: Organization;
  project?: Project;
  user?: User;
  machineAccess?: MachineAccess;
};

export let applyEnabledFlags = (flags: Flags, enabled: string | undefined): Flags => {
  let names = new Set(
    (enabled ?? '')
      .split(',')
      .map(name => name.trim())
      .filter(Boolean)
  );
  if (names.size === 0) return flags;

  let result: Record<string, unknown> = { ...flags };
  for (let [name, value] of Object.entries(flags)) {
    if (typeof value === 'number' || typeof value === 'string') continue;
    if (names.has('*') || names.has(name)) result[name] = true;
  }
  return result as Flags;
};

let flagProviderRef = {
  current: async (params: FlagProviderParams) =>
    applyEnabledFlags(defaultFlags, process.env.METORIAL_ENABLED_FLAGS)
};

export let setFlagProvider = (provider: (params: FlagProviderParams) => Promise<Flags>) => {
  flagProviderRef.current = provider;
};

export let isAiAvailable = () => !!process.env.AI_GATEWAY_API_KEY?.trim();

export let aiAvailabilityUnavailableReason =
  'AI features are not available because AI_GATEWAY_API_KEY is not configured';

let aiDependentFlags = ['assistant-enabled'] as const satisfies readonly (keyof Flags)[];

export let applyAiAvailability = (flags: Flags, available: boolean): Flags => {
  if (available) return { ...flags, 'ai-available': true };

  let result: Flags = {
    ...flags,
    'ai-available': disabledFlag(aiAvailabilityUnavailableReason)
  };
  for (let flag of aiDependentFlags) {
    result[flag] = disabledFlag(aiAvailabilityUnavailableReason);
  }
  return result;
};

export let isTelemetryExportConfigured = () => !!process.env.TELEMETRY_EXPORT_API_URL?.trim();

export let telemetryExportUnavailableReason =
  'Data exports are not available because TELEMETRY_EXPORT_API_URL is not configured';

// Whether the organization uses data exports instead of legacy audit log streams. It follows the
// organization's migration state, so no flag provider can switch it on its own.
export let getTelemetryExportFlag = (
  organization: Pick<Organization, 'telemetryExportMode'>
): FlagValue => {
  if (!isTelemetryExportConfigured()) return disabledFlag(telemetryExportUnavailableReason);

  return organization.telemetryExportMode == 'telemetry_export'
    ? true
    : disabledFlag('This organization still uses legacy audit log streams');
};

export let getFlags = async (params: FlagProviderParams): Promise<Flags> => {
  let flags = await flagProviderRef.current(params);
  return {
    ...applyAiAvailability(flags, isAiAvailable()),
    'ai-reviews-available': isAiReviewConfigured(),
    'telemetry-export': getTelemetryExportFlag(params.organization)
  };
};
