import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import type { AiGatewayRuleset } from '@metorial/module-ai-gateway';
import {
  aiGatewayEffectiveRulesType,
  aiGatewayRulesetAssignmentType,
  aiGatewayRulesetType
} from '../../types';
import {
  aiGatewayLimitIntervalSchema,
  aiGatewayLimitMetricSchema,
  aiGatewayLimitModeSchema,
  aiGatewayRulesetOwnerScopeSchema
} from './_shared';
import { aiGatewayGuardrailPolicySchema, presentAiGatewayGuardrailPolicy } from './guardrail';

let piiTypes = ['email', 'phone', 'credit_card', 'iban', 'ssn', 'ip_address'] as const;

let enforcedSchema = v.boolean({
  description:
    'Whether rulesets further down the chain are bound by this rule. Only honoured on shared and global rulesets.'
});

let actionSchema = v.enumOf(['block', 'redact', 'flag'], {
  description:
    'What happens to a request that matches. `block` rejects it, `redact` replaces the value with a placeholder, `flag` only records the match.'
});

let termsActionSchema = v.enumOf(['block', 'flag'], {
  description:
    'What happens to a request that matches. `block` rejects it, `flag` only records the match.'
});

let outputSchema = v.nullable(
  v.literal('flag', {
    description:
      '`flag` when model responses are scanned and matches recorded. `null` when responses are not scanned.'
  })
);

type Config = AiGatewayRuleset['config'];

type Check<T> = T | null | undefined;

let presentCheck = <T extends { enforced?: boolean }, R>(
  check: Check<T>,
  present: (check: T | null) => R
) =>
  check === undefined
    ? null
    : {
        enabled: check !== null,
        enforced: check?.enforced ?? false,
        ...present(check)
      };

export let presentAiGatewayRulesetConfig = (config: Config) => ({
  guardrails: config.guardrails
    ? {
        pii: presentCheck(config.guardrails.pii, pii => ({
          input: pii?.input ?? null,
          output: pii?.output ?? null,
          types: pii?.types ?? null
        })),
        secrets: presentCheck(config.guardrails.secrets, secrets => ({
          input: secrets?.input ?? null,
          output: secrets?.output ?? null
        })),
        blocked_terms: presentCheck(config.guardrails.blockedTerms, terms => ({
          input: terms?.input ?? null,
          output: terms?.output ?? null,
          terms: terms?.terms ?? [],
          include_inherited: terms?.includeInherited ?? false
        }))
      }
    : null,

  response_cache: config.responseCache
    ? {
        enabled: config.responseCache.enabled,
        ttl_seconds: config.responseCache.ttlSeconds ?? null,
        scope: config.responseCache.scope ?? null,
        enforced: config.responseCache.enforced ?? false
      }
    : null,

  prompt_caching: config.promptCaching
    ? {
        mode: config.promptCaching.mode,
        affinity: config.promptCaching.affinity ?? null,
        enforced: config.promptCaching.enforced ?? false
      }
    : null,

  data: config.data
    ? {
        zdr: config.data.zdr
          ? { required: config.data.zdr.required, enforced: config.data.zdr.enforced ?? false }
          : null,
        content_logging: config.data.contentLogging
          ? {
              enabled: config.data.contentLogging.enabled,
              enforced: config.data.contentLogging.enforced ?? false
            }
          : null
      }
    : null
});

let checkDescription = (name: string) =>
  `${name} check. \`null\` when the ruleset has no opinion and a further ruleset decides, \`enabled: false\` when it turns the check off.`;

let checkSchema = <T extends Record<string, any>>(name: string, fields: T) =>
  v.nullable(
    v.object({
      enabled: v.boolean({
        description: 'Whether the check is on. The other fields are `null` when it is off.'
      }),
      enforced: enforcedSchema,
      ...fields
    }),
    { description: checkDescription(name) }
  );

export let aiGatewayRulesetConfigSchema = v.object(
  {
    guardrails: v.nullable(
      v.object({
        pii: checkSchema('Personal data', {
          input: v.nullable(actionSchema),
          output: outputSchema,
          types: v.nullable(
            v.array(v.enumOf([...piiTypes], { description: 'Kind of personal data.' }), {
              description: 'Kinds of personal data looked for. `null` for all of them.'
            })
          )
        }),
        secrets: checkSchema('Credentials', {
          input: v.nullable(actionSchema),
          output: outputSchema
        }),
        blocked_terms: checkSchema('Blocked terms', {
          input: v.nullable(termsActionSchema),
          output: outputSchema,
          terms: v.array(v.string(), {
            description: 'Words or phrases looked for, matched as whole words ignoring case.'
          }),
          include_inherited: v.boolean({
            description:
              'Whether the terms of rulesets further down the chain are added to these instead of being replaced.'
          })
        })
      }),
      { description: 'Guardrail checks. `null` when the ruleset has no opinion on any.' }
    ),

    response_cache: v.nullable(
      v.object({
        enabled: v.boolean({
          description: 'Whether identical requests are answered from cache.'
        }),
        ttl_seconds: v.nullable(
          v.number({ description: 'How long a response stays cached.' })
        ),
        scope: v.nullable(
          v.enumOf(['token', 'instance'], {
            description: 'Whether cached responses are shared across tokens.'
          })
        ),
        enforced: enforcedSchema
      }),
      { description: 'Response caching. `null` when the ruleset has no opinion.' }
    ),

    prompt_caching: v.nullable(
      v.object({
        mode: v.enumOf(['off', 'auto'], {
          description: 'Whether provider prompt caching is requested automatically.'
        }),
        affinity: v.nullable(
          v.enumOf(['instance', 'token', 'off'], {
            description: 'How requests are routed to benefit from provider caches.'
          })
        ),
        enforced: enforcedSchema
      }),
      { description: 'Prompt caching. `null` when the ruleset has no opinion.' }
    ),

    data: v.nullable(
      v.object({
        zdr: v.nullable(
          v.object({
            required: v.boolean({
              description: 'Whether requests only go to providers with zero data retention.'
            }),
            enforced: enforcedSchema
          }),
          { description: 'Zero data retention. `null` when the ruleset has no opinion.' }
        ),
        content_logging: v.nullable(
          v.object({
            enabled: v.boolean({
              description: 'Whether request and response content is stored in the logs.'
            }),
            enforced: enforcedSchema
          }),
          { description: 'Content logging. `null` when the ruleset has no opinion.' }
        )
      }),
      { description: 'Data handling. `null` when the ruleset has no opinion on any.' }
    )
  },
  {
    description:
      'The rules this ruleset sets. A section that is `null` is left to other rulesets.'
  }
);

let ownerSchema = v.object(
  {
    scope: aiGatewayRulesetOwnerScopeSchema,
    token: v.nullable(
      v.object({
        id: v.string({ description: 'Token ID.' }),
        name: v.string({ description: 'Token name.' })
      }),
      { description: 'Token the custom rules belong to. `null` unless `scope` is `token`.' }
    ),
    consumer: v.nullable(
      v.object({
        id: v.string({ description: 'Consumer ID.' }),
        name: v.string({ description: 'Consumer name.' })
      }),
      {
        description:
          'Consumer the custom rules belong to. `null` unless `scope` is `consumer`.'
      }
    )
  },
  { description: 'Who the ruleset belongs to.' }
);

export let v1AiGatewayRulesetPresenter = Presenter.create(aiGatewayRulesetType)
  .presenter(async ({ ruleset }) => ({
    object: 'ai_gateway.ruleset' as const,

    id: ruleset.id,
    kind: ruleset.kind,
    name: ruleset.name,
    description: ruleset.description,
    priority: ruleset.priority,

    owner: {
      scope: ruleset.owner.scope,
      token: ruleset.owner.token
        ? { id: ruleset.owner.token.id, name: ruleset.owner.token.name }
        : null,
      consumer: ruleset.owner.consumer
        ? { id: ruleset.owner.consumer.ref, name: ruleset.owner.consumer.name }
        : null
    },

    config: presentAiGatewayRulesetConfig(ruleset.config),
    model_access: {
      model_default: ruleset.modelAccess.modelDefault,
      provider_default: ruleset.modelAccess.providerDefault,
      rule_count: ruleset.modelAccess.ruleCount
    },
    limit_count: ruleset.limitCount,
    assignment_count: ruleset.assignmentCount,

    created_at: ruleset.createdAt,
    updated_at: ruleset.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.ruleset', {
        description: 'String representing the object’s type.'
      }),

      id: v.string({ description: 'Unique ID.', examples: ['agrs_0mabc123'] }),
      kind: v.enumOf(['global', 'shared', 'custom'], {
        description:
          'The global ruleset that applies to everything, a shared ruleset you assign, or the custom rules of one token or consumer.'
      }),
      name: v.nullable(
        v.string({ description: 'Display name. `null` for the global and custom rulesets.' })
      ),
      description: v.nullable(v.string({ description: 'What the ruleset is for.' })),
      priority: v.number({
        description:
          'Position among shared rulesets. When two rulesets disagree, the lower number wins.'
      }),

      owner: ownerSchema,

      config: aiGatewayRulesetConfigSchema,
      model_access: v.object(
        {
          model_default: v.nullable(
            v.enumOf(['allow', 'block'], {
              description: 'What happens to models no rule matches. `null` leaves it open.'
            })
          ),
          provider_default: v.nullable(
            v.enumOf(['allow', 'block'], {
              description: 'What happens to providers no rule matches. `null` leaves it open.'
            })
          ),
          rule_count: v.number({ description: 'Number of model access rules.' })
        },
        { description: 'Summary of the ruleset’s model access rules.' }
      ),
      limit_count: v.number({ description: 'Number of limits in the ruleset.' }),
      assignment_count: v.number({
        description: 'Number of consumers, groups and tokens the ruleset is assigned to.'
      }),

      created_at: v.date({ description: 'Creation time.' }),
      updated_at: v.date({ description: 'Last update time.' })
    })
  )
  .build();

export let v1AiGatewayRulesetAssignmentPresenter = Presenter.create(
  aiGatewayRulesetAssignmentType
)
  .presenter(async ({ assignment }) => ({
    object: 'ai_gateway.ruleset_assignment' as const,

    id: assignment.id,
    ruleset: {
      id: assignment.ruleset.id,
      kind: assignment.ruleset.kind,
      name: assignment.ruleset.name,
      priority: assignment.ruleset.priority
    },
    subject: {
      kind: assignment.subject.kind,
      id:
        assignment.subject.consumerGroup?.ref ??
        assignment.subject.consumer?.ref ??
        assignment.subject.token?.id ??
        '',
      name:
        assignment.subject.consumerGroup?.name ??
        assignment.subject.consumer?.name ??
        assignment.subject.token?.name ??
        null
    },

    created_at: assignment.createdAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.ruleset_assignment', {
        description: 'String representing the object’s type.'
      }),

      id: v.string({ description: 'Unique ID.', examples: ['agra_0mabc123'] }),
      ruleset: v.object(
        {
          id: v.string({ description: 'Ruleset ID.' }),
          kind: v.enumOf(['global', 'shared', 'custom'], { description: 'Kind of ruleset.' }),
          name: v.nullable(v.string({ description: 'Ruleset name.' })),
          priority: v.number({ description: 'Position among shared rulesets.' })
        },
        { description: 'The assigned ruleset.' }
      ),
      subject: v.object(
        {
          kind: v.enumOf(['consumer_group', 'consumer', 'token'], {
            description: 'What the ruleset is assigned to.'
          }),
          id: v.string({ description: 'ID of the group, consumer or token.' }),
          name: v.nullable(v.string({ description: 'Name of the group, consumer or token.' }))
        },
        { description: 'Who the ruleset is assigned to.' }
      ),

      created_at: v.date({ description: 'When the ruleset was assigned.' })
    })
  )
  .build();

export let v1AiGatewayEffectiveRulesPresenter = Presenter.create(aiGatewayEffectiveRulesType)
  .presenter(async ({ rules }) => ({
    object: 'ai_gateway.effective_rules' as const,

    rulesets: rules.rulesets.map(ruleset => ({
      id: ruleset.id,
      kind: ruleset.kind,
      name: ruleset.name,
      tier: ruleset.tier
    })),
    guardrails: presentAiGatewayGuardrailPolicy(rules.guardrails),
    response_cache: {
      enabled: rules.responseCache.enabled,
      ttl_seconds: rules.responseCache.ttlSeconds,
      scope: rules.responseCache.scope
    },
    prompt_caching: {
      mode: rules.promptCaching.mode,
      affinity: rules.promptCaching.affinity
    },
    data: {
      zdr_required: rules.data.zdrRequired,
      content_logging: rules.data.contentLogging
    },
    limits: rules.limits.flatMap(scope =>
      scope.limits.map(limit => ({
        id: limit.id,
        ruleset_id: limit.rulesetId,
        scope: scope.scope,
        metric: limit.metric,
        amount: limit.amount,
        interval: limit.interval,
        mode: limit.mode
      }))
    ),
    sources: Object.entries(rules.sources).map(([rule, sources]) => ({
      rule,
      rulesets: (sources ?? []).map(source => ({
        id: source.rulesetId,
        enforced: source.enforced
      }))
    }))
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.effective_rules', {
        description: 'String representing the object’s type.'
      }),

      rulesets: v.array(
        v.object({
          id: v.string({ description: 'Ruleset ID.' }),
          kind: v.enumOf(['global', 'shared', 'custom'], { description: 'Kind of ruleset.' }),
          name: v.nullable(v.string({ description: 'Ruleset name.' })),
          tier: v.enumOf(['token', 'consumer', 'group', 'global'], {
            description: 'Where in the chain the ruleset was found.'
          })
        }),
        { description: 'The rulesets that apply, closest first.' }
      ),
      guardrails: aiGatewayGuardrailPolicySchema(
        'The guardrails that apply. `null` when none are on.'
      ),
      response_cache: v.object(
        {
          enabled: v.boolean({ description: 'Whether identical requests are cached.' }),
          ttl_seconds: v.number({ description: 'How long a response stays cached.' }),
          scope: v.enumOf(['token', 'instance'], {
            description: 'Who shares cached responses.'
          })
        },
        { description: 'The response caching that applies.' }
      ),
      prompt_caching: v.object(
        {
          mode: v.enumOf(['off', 'auto'], { description: 'Prompt caching mode.' }),
          affinity: v.enumOf(['instance', 'token', 'off'], {
            description: 'Cache-aware routing.'
          })
        },
        { description: 'The prompt caching that applies.' }
      ),
      data: v.object(
        {
          zdr_required: v.boolean({
            description: 'Whether only zero data retention providers are used.'
          }),
          content_logging: v.boolean({ description: 'Whether content is stored in the logs.' })
        },
        { description: 'The data handling that applies.' }
      ),
      limits: v.array(
        v.object({
          id: v.string({ description: 'Limit ID.' }),
          ruleset_id: v.string({ description: 'Ruleset the limit comes from.' }),
          scope: v.enumOf(['token', 'consumer', 'instance', 'assignment'], {
            description: 'What the limit counts.'
          }),
          metric: aiGatewayLimitMetricSchema,
          amount: v.number({ description: 'The most that can be used per interval.' }),
          interval: aiGatewayLimitIntervalSchema,
          mode: aiGatewayLimitModeSchema
        }),
        { description: 'Limits that count against the subject.' }
      ),
      sources: v.array(
        v.object({
          rule: v.string({
            description: 'The rule, such as `guardrails.pii` or `data.zdr`.'
          }),
          rulesets: v.array(
            v.object({
              id: v.string({ description: 'Ruleset ID.' }),
              enforced: v.boolean({ description: 'Whether the rule was enforced.' })
            }),
            { description: 'Rulesets that decided the rule.' }
          )
        }),
        { description: 'Which rulesets decided each rule, so you can see why it applies.' }
      )
    })
  )
  .build();
