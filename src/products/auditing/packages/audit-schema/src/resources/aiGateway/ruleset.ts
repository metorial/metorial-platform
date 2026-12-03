import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayRulesetAuditResource = resource({
  name: 'ai_gateway_ruleset',
  payload: v.typedAny<{
    id: string;
    kind: 'global' | 'shared' | 'custom';
    name: string | null;
    description: string | null;
    priority: number;
    config: Record<string, unknown>;
  }>('ai_gateway_ruleset'),
  presenter: undefined,
  actions: {
    create: true,
    update: true,
    archive: true
  }
});
