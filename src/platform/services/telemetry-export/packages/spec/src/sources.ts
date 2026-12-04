import type { ExportRecord, Signal, SourceKind } from './record';

export type ScopeLevel = 'organization' | 'project' | 'instance';

export type SourceEntitlement = 'audit_log_streams' | 'agent_tracking' | 'ai_gateway';

export type ExportSourceDefinition = {
  kind: SourceKind;
  name: string;
  description: string;
  signals: Signal[];
  scopeLevel: ScopeLevel;
  entitlement: SourceEntitlement;
  available: boolean;
  datadog: {
    ddsource: string;
    format?: (record: ExportRecord) => Record<string, unknown>;
  };
  splunk: {
    sourcetype?: string;
    event?: (record: ExportRecord) => unknown;
  };
};

export let exportSource = (definition: ExportSourceDefinition) => definition;

export let auditLogsSource = exportSource({
  kind: 'audit_logs',
  name: 'Audit Logs',
  description: 'Every change made in your organization, as recorded in the audit log.',
  signals: ['log'],
  scopeLevel: 'organization',
  entitlement: 'audit_log_streams',
  available: true,
  datadog: {
    ddsource: 'metorial-audit-log',
    format: record => ({
      message: record.message,
      service: 'metorial',
      ddsource: 'metorial-audit-log',
      status: 'info',
      timestamp: record.timestamp,
      audit_log: record.attributes
    })
  },
  splunk: {
    event: record => record.attributes
  }
});

export let agentTrackingSource = exportSource({
  kind: 'agent_tracking',
  name: 'Agent Tracking',
  description: 'Sessions, tool calls and usage reported by your AI agents.',
  signals: ['log', 'span', 'metric'],
  scopeLevel: 'instance',
  entitlement: 'agent_tracking',
  available: false,
  datadog: { ddsource: 'metorial-agent-tracking' },
  splunk: { sourcetype: 'metorial:agent_tracking' }
});

export let aiGatewaySource = exportSource({
  kind: 'ai_gateway',
  name: 'AI Gateway',
  description: 'Inference requests, routing decisions and cost from the AI gateway.',
  signals: ['log', 'metric'],
  scopeLevel: 'instance',
  entitlement: 'ai_gateway',
  available: false,
  datadog: { ddsource: 'metorial-ai-gateway' },
  splunk: { sourcetype: 'metorial:ai_gateway' }
});

export let exportSources: Record<SourceKind, ExportSourceDefinition> = {
  audit_logs: auditLogsSource,
  agent_tracking: agentTrackingSource,
  ai_gateway: aiGatewaySource
};

export let getExportSource = (kind: SourceKind) => exportSources[kind];

export let availableSourceKinds = () =>
  Object.values(exportSources)
    .filter(source => source.available)
    .map(source => source.kind);
