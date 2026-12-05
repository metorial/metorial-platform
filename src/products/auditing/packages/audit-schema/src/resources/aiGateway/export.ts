import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayExportAuditResource = resource({
  name: 'ai_gateway_export',
  payload: v.typedAny<{
    id: string;
    kind: 'logs' | 'usage';
    format: 'csv' | 'jsonl';
    from: Date;
    to: Date;
    query: Record<string, unknown>;
    includeContent: boolean;
    expiresAt: Date;
  }>('ai_gateway_export'),
  presenter: undefined,
  actions: {
    create: true
  }
});
