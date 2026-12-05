import type { ScopedInstance } from './scope';
import { aiGatewayConsumerService } from '../services/aiGatewayConsumer';
import { aiGatewayTokenService } from '../services/aiGatewayToken';

export type AiGatewayRulesetOwnerInput =
  | { scope: 'instance' }
  | { scope: 'token'; tokenId: string }
  | { scope: 'consumer'; consumerId: string }
  | { scope: 'ruleset'; rulesetId: string };

export let resolveRulesetOwner = async (d: {
  instance: ScopedInstance;
  owner: AiGatewayRulesetOwnerInput;
}) => {
  let { owner } = d;

  if (owner.scope == 'instance') return { scope: 'instance' as const };

  if (owner.scope == 'ruleset')
    return { scope: 'ruleset' as const, rulesetId: owner.rulesetId };

  if (owner.scope == 'token') {
    let token = await aiGatewayTokenService.get({
      instance: d.instance,
      gatewayTokenId: owner.tokenId
    });

    return { scope: 'token' as const, tokenId: token.id };
  }

  let consumer = await aiGatewayConsumerService.ensure({
    instance: d.instance,
    consumerId: owner.consumerId
  });

  return { scope: 'consumer' as const, consumerRef: consumer.id };
};
