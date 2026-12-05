import { badRequestError, ServiceError } from '@lowerdeck/error';
import { v } from '@lowerdeck/validation';
import type { AiGatewayRulesetOwnerInput } from '@metorial/module-ai-gateway';

export let rulesetOwnerScopes = ['instance', 'token', 'consumer', 'ruleset'] as const;

export let ownerScopeValidator = v.enumOf(rulesetOwnerScopes, {
  description:
    'Whose rules these are: the global rules of the instance, the custom rules of one token or one consumer, or a shared ruleset.'
});

export let ownerTokenIdValidator = v.optional(
  v.string({ description: 'Token the rules belong to. Required for scope `token`.' })
);

export let ownerConsumerIdValidator = v.optional(
  v.string({ description: 'Consumer the rules belong to. Required for scope `consumer`.' })
);

export let ownerRulesetIdValidator = v.optional(
  v.string({
    description: 'Shared ruleset the rules belong to. Required for scope `ruleset`.'
  })
);

export let ownerBodyFields = {
  scope: ownerScopeValidator,
  token_id: ownerTokenIdValidator,
  consumer_id: ownerConsumerIdValidator,
  ruleset_id: ownerRulesetIdValidator
};

type OwnerFields = {
  scope: (typeof rulesetOwnerScopes)[number];
  token_id?: string;
  consumer_id?: string;
  ruleset_id?: string;
};

let missing = (field: string, scope: string) =>
  new ServiceError(
    badRequestError({ message: `\`${field}\` is required when \`scope\` is \`${scope}\`.` })
  );

export let toRulesetOwner = (d: OwnerFields): AiGatewayRulesetOwnerInput => {
  if (
    (d.token_id !== undefined && d.scope != 'token') ||
    (d.consumer_id !== undefined && d.scope != 'consumer') ||
    (d.ruleset_id !== undefined && d.scope != 'ruleset')
  ) {
    throw new ServiceError(
      badRequestError({ message: 'Owner IDs must match the requested scope.' })
    );
  }

  if (d.scope == 'instance') return { scope: 'instance' };

  if (d.scope == 'token') {
    if (!d.token_id) throw missing('token_id', d.scope);
    return { scope: 'token', tokenId: d.token_id };
  }

  if (d.scope == 'consumer') {
    if (!d.consumer_id) throw missing('consumer_id', d.scope);
    return { scope: 'consumer', consumerId: d.consumer_id };
  }

  if (!d.ruleset_id) throw missing('ruleset_id', d.scope);
  return { scope: 'ruleset', rulesetId: d.ruleset_id };
};

export let ownerFilterFields = {
  scope: v.optional(v.enumOf(['instance']), {
    description: 'Pass `instance` to only return the global rules of the instance.'
  }),
  token_id: v.optional(v.string(), {
    description: 'Only the custom rules of this token.'
  }),
  consumer_id: v.optional(v.string(), {
    description: 'Only the custom rules of this consumer.'
  }),
  ruleset_id: v.optional(v.string(), {
    description: 'Only the rules of this shared ruleset.'
  })
};

export let toOwnerFilter = (d: {
  scope?: 'instance';
  token_id?: string;
  consumer_id?: string;
  ruleset_id?: string;
}): AiGatewayRulesetOwnerInput | undefined => {
  if (d.ruleset_id) return { scope: 'ruleset', rulesetId: d.ruleset_id };
  if (d.token_id) return { scope: 'token', tokenId: d.token_id };
  if (d.consumer_id) return { scope: 'consumer', consumerId: d.consumer_id };
  if (d.scope == 'instance') return { scope: 'instance' };

  return undefined;
};
