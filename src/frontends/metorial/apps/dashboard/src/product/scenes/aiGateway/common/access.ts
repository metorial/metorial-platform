import {
  useAiGatewayConfig,
  useAiGatewayCustomRules,
  useCurrentInstance,
  useCurrentOrganization,
  useDashboardFlags,
  useOrganizationScopes
} from '@metorial/state';

export let aiGatewayReadScope = 'instance.ai_gateway:read';
export let aiGatewayWriteScope = 'instance.ai_gateway:write';
export let aiGatewayLogReadScope = 'instance.ai_gateway.inference_log:read';
export let aiGatewayLogWriteScope = 'instance.ai_gateway.inference_log:write';

let isOn = (flags: Record<string, unknown> | undefined, key: string) => flags?.[key] === true;

export let getAiGatewayFeatures = (flags: Record<string, unknown> | undefined) => {
  let exports = isOn(flags, 'ai-gateway-exports');
  let logDrains = isOn(flags, 'ai-gateway-log-drains');

  return {
    enabled: isOn(flags, 'ai-gateway-enabled'),
    paid: isOn(flags, 'paid-ai-gateway'),
    caching: isOn(flags, 'ai-gateway-caching'),
    guardrails: isOn(flags, 'ai-gateway-guardrails'),
    exports,
    logDrains,
    exportsOrDrains: exports || logDrains
  };
};

export type AiGatewayFeatures = ReturnType<typeof getAiGatewayFeatures>;

export let useGatewayAccess = () => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let flags = useDashboardFlags();
  let features = getAiGatewayFeatures(
    flags.data?.flags as Record<string, unknown> | undefined
  );
  let scopes = useOrganizationScopes(features.enabled ? organization.data?.id : null);
  let gatewayInstanceId = features.enabled && features.paid ? instance.data?.id : null;
  let config = useAiGatewayConfig(gatewayInstanceId);
  let globalRules = useAiGatewayCustomRules(gatewayInstanceId, { scope: 'instance' });

  let has = (scope: string) => !!scopes.data?.scopes.includes(scope);

  return {
    ...features,
    flags,
    scopes,
    config,
    globalRules,
    globalConfig: globalRules.data?.items[0]?.config ?? null,
    instanceId: instance.data?.id,
    canRead: has(aiGatewayReadScope),
    canWrite: has(aiGatewayWriteScope),
    canReadLogs: has(aiGatewayLogReadScope),
    canDeleteLogs: has(aiGatewayLogWriteScope)
  };
};

export type GatewayAccess = ReturnType<typeof useGatewayAccess>;
