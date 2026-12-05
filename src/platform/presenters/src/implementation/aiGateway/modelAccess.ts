import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import type {
  AiGatewayModelAccessEvaluation,
  AiGatewayModelAccessRule
} from '@metorial/module-ai-gateway';
import {
  aiGatewayModelAccessEvaluationType,
  aiGatewayModelAccessPolicyType,
  aiGatewayModelAccessRuleBatchType,
  aiGatewayModelAccessRuleType,
  aiGatewayModelAccessRuleDeletionType,
  aiGatewayModelAccessTargetSearchType
} from '../../types';
import {
  aiGatewayConsumerSchema,
  aiGatewayLimitTokenSchema,
  aiGatewayRulesetOwnerScopeSchema,
  aiGatewayRulesetSummarySchema,
  presentAiGatewayConsumer
} from './_shared';

type Consumer = Parameters<typeof presentAiGatewayConsumer>[0];

let scopeSchema = aiGatewayRulesetOwnerScopeSchema;

let targetKindSchema = v.enumOf(['lab', 'family', 'model', 'provider', 'virtual_model'], {
  description:
    'What the rule matches. `lab`, `family`, `model` and `virtual_model` match the requested model; `provider` matches the upstream provider that serves it.'
});

let effectSchema = v.enumOf(['allow', 'block'], {
  description: 'Whether matching requests are allowed or blocked.'
});

let defaultSchema = (description: string) => v.enumOf(['allow', 'block'], { description });

let targetSchema = v.object(
  {
    kind: targetKindSchema,
    slug: v.string({
      description: 'Catalog slug of the lab, model family, model or provider.',
      examples: ['anthropic', 'claude-sonnet', 'claude-sonnet-4-5', 'bedrock']
    })
  },
  { description: 'The lab, model family, model or provider the rule matches.' }
);

let presentRule = (rule: AiGatewayModelAccessRule, consumer: Consumer) => ({
  object: 'ai_gateway.model_access_rule' as const,

  id: rule.id,
  scope: rule.scope,
  ruleset: { id: rule.ruleset.id, kind: rule.ruleset.kind, name: rule.ruleset.name },
  token: rule.token ? { id: rule.token.id, name: rule.token.name } : null,
  consumer: presentAiGatewayConsumer(consumer),

  target: { kind: rule.target.kind, slug: rule.target.slug },
  effect: rule.effect,
  enforced: rule.enforced,
  note: rule.note,

  created_at: rule.createdAt,
  updated_at: rule.updatedAt
});

let ruleSchema = v.object({
  object: v.literal('ai_gateway.model_access_rule', {
    description: 'String representing the object’s type.'
  }),

  id: v.string({ description: 'Unique ID.', examples: ['agmr_0mabc123'] }),
  scope: scopeSchema,
  ruleset: aiGatewayRulesetSummarySchema,
  token: aiGatewayLimitTokenSchema(
    'Token the rule applies to. `null` unless `scope` is `token`.'
  ),
  consumer: aiGatewayConsumerSchema(
    'Consumer the rule applies to. `null` unless `scope` is `consumer`, or when the consumer no longer exists.'
  ),

  target: targetSchema,
  effect: effectSchema,
  enforced: v.boolean({
    description:
      'Whether a ruleset further down the chain can override this rule. Only `block` rules can be enforced.'
  }),
  note: v.nullable(
    v.string({ description: 'Free-form note explaining the rule. `null` when unset.' })
  ),

  created_at: v.date({ description: 'Creation time.' }),
  updated_at: v.date({ description: 'Last update time.' })
});

export let v1AiGatewayModelAccessRulePresenter = Presenter.create(aiGatewayModelAccessRuleType)
  .presenter(async ({ rule, consumer }) => presentRule(rule, consumer))
  .schema(ruleSchema)
  .build();

export let v1AiGatewayModelAccessRuleBatchPresenter = Presenter.create(
  aiGatewayModelAccessRuleBatchType
)
  .presenter(async ({ batch, consumer }) => ({
    object: 'ai_gateway.model_access_rule_batch' as const,

    created_count: batch.rules.filter(rule => !rule.previous).length,
    updated_count: batch.rules.filter(rule => !!rule.previous).length,
    rules: batch.rules.map(rule => presentRule(rule, consumer))
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.model_access_rule_batch', {
        description: 'String representing the object’s type.'
      }),

      created_count: v.number({ description: 'Number of rules that did not exist before.' }),
      updated_count: v.number({
        description: 'Number of existing rules whose effect or note was replaced.'
      }),
      rules: v.array(ruleSchema, {
        description: 'The rules as they are now, in request order.'
      })
    })
  )
  .build();

export let v1AiGatewayModelAccessPolicyPresenter = Presenter.create(
  aiGatewayModelAccessPolicyType
)
  .presenter(async ({ policy }) => ({
    object: 'ai_gateway.model_access_policy' as const,

    id: policy.id,
    scope: policy.scope,
    ruleset_id: policy.rulesetId,
    token_id: policy.tokenId,
    consumer_id: policy.consumerRef,

    model_default: policy.modelDefault,
    provider_default: policy.providerDefault,
    rule_count: policy.ruleCount,

    updated_at: policy.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.model_access_policy', {
        description: 'String representing the object’s type.'
      }),

      id: v.nullable(
        v.string({
          description:
            'Unique ID. `null` until the owner’s defaults are changed or its first rule is added.',
          examples: ['agmp_0mabc123']
        })
      ),
      scope: scopeSchema,
      ruleset_id: v.nullable(
        v.string({ description: 'ID of the ruleset. `null` until the ruleset exists.' })
      ),
      token_id: v.nullable(
        v.string({ description: 'ID of the token. `null` unless `scope` is `token`.' })
      ),
      consumer_id: v.nullable(
        v.string({ description: 'ID of the consumer. `null` unless `scope` is `consumer`.' })
      ),

      model_default: v.nullable(
        defaultSchema(
          'What happens to models no lab, family, model or virtual model rule matches. `block` turns the rules into an allow list. `null` leaves it to the next ruleset.'
        )
      ),
      provider_default: v.nullable(
        defaultSchema(
          'What happens to providers no provider rule matches. `block` turns the rules into an allow list. `null` leaves it to the next ruleset.'
        )
      ),
      rule_count: v.number({ description: 'Number of rules for this owner.' }),

      updated_at: v.nullable(
        v.date({ description: 'Last update time. `null` when nothing was set yet.' })
      )
    })
  )
  .build();

let targetObjectSchema = v.object({
  object: v.literal('ai_gateway.model_access_target', {
    description: 'String representing the object’s type.'
  }),

  kind: targetKindSchema,
  slug: v.string({ description: 'Catalog slug to use as the rule target.' }),
  name: v.string({ description: 'Display name.' }),
  lab_slug: v.nullable(
    v.string({ description: 'Slug of the lab behind the target. `null` for providers.' })
  ),
  logo_url: v.nullable(v.string({ description: 'Logo URL. `null` when there is none.' })),
  model_count: v.nullable(
    v.number({
      description:
        'Number of models the target covers, or offerings for a provider. `null` for a single model.'
    })
  )
});

export let v1AiGatewayModelAccessTargetSearchPresenter = Presenter.create(
  aiGatewayModelAccessTargetSearchType
)
  .presenter(async ({ targets }) => ({
    object: 'ai_gateway.model_access_target_search' as const,

    items: targets.map(target => ({
      object: 'ai_gateway.model_access_target' as const,

      kind: target.kind,
      slug: target.slug,
      name: target.name,
      lab_slug: target.labSlug,
      logo_url: target.logo,
      model_count: target.modelCount
    }))
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.model_access_target_search', {
        description: 'String representing the object’s type.'
      }),

      items: v.array(targetObjectSchema, {
        description:
          'Matching targets, grouped by kind: labs, families, models, then providers.'
      })
    })
  )
  .build();

export let v1AiGatewayModelAccessRuleDeletionPresenter = Presenter.create(
  aiGatewayModelAccessRuleDeletionType
)
  .presenter(async ({ rules }) => ({
    object: 'ai_gateway.model_access_rule_deletion' as const,

    deleted_count: rules.length,
    rules: rules.map(({ rule, consumer }) => presentRule(rule, consumer))
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.model_access_rule_deletion', {
        description: 'String representing the object’s type.'
      }),

      deleted_count: v.number({ description: 'Number of rules that were deleted.' }),
      rules: v.array(ruleSchema, { description: 'The rules as they were before deletion.' })
    })
  )
  .build();

type Decision = AiGatewayModelAccessEvaluation['modelDecision'];

let presentStep = (step: Decision['steps'][number]) => ({
  policy_id: step.policyId,
  ruleset_id: step.rulesetId,
  tier: step.tier,
  allowed: step.allowed,
  rule: step.rule
    ? {
        id: step.rule.id,
        target: step.rule.target,
        effect: step.rule.effect,
        enforced: step.rule.enforced
      }
    : null,
  default: step.default
});

let presentDecision = (
  decision: Pick<Decision, 'allowed' | 'enforced' | 'steps' | 'decidedBy' | 'blockedBy'>
) => ({
  allowed: decision.allowed,
  enforced: decision.enforced,
  steps: decision.steps.map(presentStep),
  decided_by: decision.decidedBy ? presentStep(decision.decidedBy) : null,
  blocked_by: decision.blockedBy ? presentStep(decision.blockedBy) : null
});

let stepSchema = v.object(
  {
    policy_id: v.string({ description: 'ID of the policy this step evaluated.' }),
    ruleset_id: v.string({ description: 'ID of the ruleset the policy belongs to.' }),
    tier: v.enumOf(['token', 'consumer', 'group', 'global'], {
      description: 'Which part of the chain the ruleset applied through.'
    }),
    allowed: v.nullable(
      v.boolean({
        description:
          'Whether this policy allows the request. `null` when the policy has no opinion.'
      })
    ),
    rule: v.nullable(
      v.object(
        {
          id: v.string({ description: 'Unique ID.' }),
          target: targetSchema,
          effect: effectSchema,
          enforced: v.boolean({ description: 'Whether the rule is enforced.' })
        },
        { description: 'The rule that decided. `null` when the policy default decided.' }
      )
    ),
    default: v.nullable(defaultSchema('The policy default that applies when no rule matches.'))
  },
  { description: 'One policy’s decision.' }
);

let decisionFields = {
  allowed: v.boolean({ description: 'Whether the request is allowed after every ruleset.' }),
  enforced: v.boolean({
    description: 'Whether the outcome comes from an enforced rule or default.'
  }),
  steps: v.array(stepSchema, {
    description:
      'Each ruleset’s decision, in the order they apply: token, consumer, group, then global.'
  }),
  decided_by: v.nullable(stepSchema),
  blocked_by: v.nullable(stepSchema)
};

export let v1AiGatewayModelAccessEvaluationPresenter = Presenter.create(
  aiGatewayModelAccessEvaluationType
)
  .presenter(async ({ evaluation }) => ({
    object: 'ai_gateway.model_access_evaluation' as const,

    model: {
      slug: evaluation.model.slug,
      name: evaluation.model.name,
      family_slug: evaluation.model.familySlug,
      lab: evaluation.model.lab
    },
    allowed: evaluation.allowed,
    model_decision: presentDecision(evaluation.modelDecision),
    providers: evaluation.providers.map(provider => ({
      slug: provider.slug,
      name: provider.name,
      ...presentDecision(provider)
    }))
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.model_access_evaluation', {
        description: 'String representing the object’s type.'
      }),

      model: v.object(
        {
          slug: v.string({ description: 'Catalog slug of the model.' }),
          name: v.string({ description: 'Display name.' }),
          family_slug: v.nullable(
            v.string({ description: 'Slug of the model family. `null` when it has none.' })
          ),
          lab: v.object(
            {
              slug: v.string({ description: 'Slug of the lab.' }),
              name: v.string({ description: 'Display name of the lab.' })
            },
            { description: 'The lab behind the model.' }
          )
        },
        { description: 'The model the requested name resolved to.' }
      ),
      allowed: v.boolean({
        description:
          'Whether a request could be served: the model is allowed and at least one of its providers is.'
      }),
      model_decision: v.object(decisionFields, {
        description: 'How lab, family and model rules decided.'
      }),
      providers: v.array(
        v.object({
          slug: v.string({ description: 'Slug of the provider.' }),
          name: v.string({ description: 'Display name of the provider.' }),
          ...decisionFields
        }),
        {
          description: 'How provider rules decided, for every provider that offers the model.'
        }
      )
    })
  )
  .build();
