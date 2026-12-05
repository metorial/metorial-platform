import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayRulesetAssignmentAuditResource = resource({
  name: 'ai_gateway_ruleset_assignment',
  payload: v.typedAny<{
    id: string;
    rulesetId: string;
    rulesetName: string | null;
    subjectKind: 'consumer_group' | 'consumer' | 'token';
    subjectId: string;
    subjectName: string | null;
  }>('ai_gateway_ruleset_assignment'),
  presenter: undefined,
  actions: {
    create: true,
    delete: true
  }
});
