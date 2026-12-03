import { badRequestError, ServiceError } from '@lowerdeck/error';
import { v, type ValidationTypeValue } from '@lowerdeck/validation';

export let limitNameValidator = v.string({
  description: 'Display name. Unique names are not required.',
  modifiers: [v.minLength(1), v.maxLength(200)]
});

export let limitMetricValidator = v.enumOf(['requests', 'tokens', 'spend_usd'], {
  description: 'What the limit counts. `spend_usd` counts what Metorial bills for requests.'
});

export let limitAmountValidator = v.number({
  description: 'The most that can be used per interval.',
  modifiers: [v.positive()]
});

export let limitIntervalValidator = v.enumOf(['1m', '1h', '1d', '1mo'], {
  description: 'The window the amount applies to.'
});

export let limitModeValidator = v.enumOf(['enforce', 'monitor'], {
  description:
    '`enforce` rejects requests once the amount is reached. `monitor` only counts usage, for example as a budget for alerts, and never rejects. Defaults to `enforce`.'
});

export let limitPoolValidator = v.enumOf(['member', 'shared'], {
  description:
    '`member` counts each consumer the ruleset applies to separately. `shared` counts everyone the ruleset applies to together. Defaults to `member`.'
});

export let limitEnforcedValidator = v.boolean({
  description:
    'Whether rulesets further down the chain have to stay within this limit. Only limits of shared and global rulesets can be enforced.'
});

export let tokenMetadataValidator = v.record(v.string({ modifiers: [v.maxLength(256)] }), {
  description:
    'User-defined metadata that virtual model rules can read. Replaces existing metadata when updated.'
});

let guardrailOutputValidator = v.optional(
  v.enumOf(['flag'], {
    description:
      'Set to `flag` to also scan model responses and record matches in the inference log. Responses are never changed. Omit to leave responses unscanned.'
  })
);

export let guardrailPolicyValidator = v.object(
  {
    pii: v.optional(
      v.object({
        input: v.enumOf(['block', 'redact', 'flag'], {
          description:
            'What happens when a request contains personal data. `block` rejects it with a `guardrail_blocked` error before it reaches the model. `redact` replaces each value with a placeholder such as `[EMAIL_1]`, so the model, the cache and stored content only see the placeholder. `flag` lets the request through unchanged.'
        }),
        output: guardrailOutputValidator,
        types: v.optional(
          v.array(
            v.enumOf(['email', 'phone', 'credit_card', 'iban', 'ssn', 'ip_address'], {
              description:
                '`phone` matches international numbers starting with `+` and formatted North American numbers. `ssn` matches US social security numbers. `credit_card` only matches numbers with a valid checksum.'
            }),
            {
              description: 'Kinds of personal data to look for. Omit to look for all of them.',
              modifiers: [v.maxLength(10)]
            }
          )
        )
      }),
      { description: 'Detects personal data in prompts.' }
    ),
    secrets: v.optional(
      v.object({
        input: v.enumOf(['block', 'redact', 'flag'], {
          description:
            'What happens when a request contains a credential. `block` rejects it with a `guardrail_blocked` error before it reaches the model. `redact` replaces each credential with a `[SECRET_1]` placeholder. `flag` lets the request through unchanged.'
        }),
        output: guardrailOutputValidator
      }),
      {
        description:
          'Detects API keys and credentials of common providers, JSON web tokens and private keys in prompts.'
      }
    ),
    blocked_terms: v.optional(
      v.object({
        input: v.enumOf(['block', 'flag'], {
          description:
            'What happens when a request contains a term. `block` rejects it with a `guardrail_blocked` error, which does not say which term matched. `flag` lets the request through unchanged.'
        }),
        output: guardrailOutputValidator,
        terms: v.array(v.string({ modifiers: [v.minLength(2), v.maxLength(100)] }), {
          description:
            'Words or phrases to look for, matched as whole words and ignoring case and repeated whitespace. Up to 500 terms and 50,000 bytes in total.',
          modifiers: [v.maxLength(500)]
        })
      }),
      { description: 'Detects words or phrases you list in prompts.' }
    )
  },
  {
    description:
      'Checks that run on every request. Omit a check to turn it off. Matched values are never stored: inference logs only record which check matched, the kind of value and how often.'
  }
);

export let toGuardrailPolicy = (
  policy: ValidationTypeValue<typeof guardrailPolicyValidator>
) => ({
  pii: policy.pii,
  secrets: policy.secrets,
  blockedTerms: policy.blocked_terms
});

let ruleEnforcedValidator = v.optional(
  v.boolean({
    description:
      'Whether rulesets further down the chain are bound by this rule. Only honoured on shared and global rulesets. Defaults to `false`.'
  })
);

let rulePiiTypesValidator = v.optional(
  v.array(
    v.enumOf(['email', 'phone', 'credit_card', 'iban', 'ssn', 'ip_address'], {
      description:
        '`phone` matches international numbers starting with `+` and formatted North American numbers. `ssn` matches US social security numbers. `credit_card` only matches numbers with a valid checksum.'
    }),
    {
      description: 'Kinds of personal data to look for. Omit to look for all of them.',
      modifiers: [v.maxLength(10)]
    }
  )
);

let check = <T extends Record<string, any>>(fields: T) =>
  v.object(
    {
      enabled: v.boolean({
        description:
          'Whether the check is on. `false` turns it off for everything this ruleset reaches, and the other fields are then ignored.'
      }),
      ...fields
    },
    { description: 'One guardrail check.' }
  );

let guardrailsRuleValidator = v.object(
  {
    pii: v.optional(
      v.nullable(
        check({
          input: v.optional(
            v.enumOf(['block', 'redact', 'flag'], {
              description:
                'What happens when a request contains personal data. `block` rejects it, `redact` replaces each value with a placeholder such as `[EMAIL_1]`, `flag` lets it through unchanged. Required when the check is on.'
            })
          ),
          output: guardrailOutputValidator,
          types: rulePiiTypesValidator,
          enforced: ruleEnforcedValidator
        })
      ),
      {
        description:
          'Detects personal data in prompts. Omit or pass `null` to leave the check to other rulesets.'
      }
    ),
    secrets: v.optional(
      v.nullable(
        check({
          input: v.optional(
            v.enumOf(['block', 'redact', 'flag'], {
              description:
                'What happens when a request contains a credential. `block` rejects it, `redact` replaces it with `[SECRET_1]`, `flag` lets it through unchanged. Required when the check is on.'
            })
          ),
          output: guardrailOutputValidator,
          enforced: ruleEnforcedValidator
        })
      ),
      {
        description:
          'Detects API keys, tokens and private keys in prompts. Omit or pass `null` to leave the check to other rulesets.'
      }
    ),
    blocked_terms: v.optional(
      v.nullable(
        check({
          input: v.optional(
            v.enumOf(['block', 'flag'], {
              description:
                'What happens when a request contains a term. `block` rejects it without saying which term matched, `flag` lets it through unchanged. Required when the check is on.'
            })
          ),
          output: guardrailOutputValidator,
          terms: v.optional(
            v.array(v.string({ modifiers: [v.minLength(2), v.maxLength(100)] }), {
              description:
                'Words or phrases to look for, matched as whole words and ignoring case and repeated whitespace. Required when the check is on. Up to 500 terms.',
              modifiers: [v.maxLength(500)]
            })
          ),
          include_inherited: v.optional(
            v.boolean({
              description:
                'Add the terms of rulesets further down the chain to these instead of replacing them. Defaults to `false`.'
            })
          ),
          enforced: ruleEnforcedValidator
        })
      ),
      {
        description:
          'Detects words or phrases you list in prompts. Omit or pass `null` to leave the check to other rulesets.'
      }
    )
  },
  {
    description:
      'Guardrail checks. A check that is omitted is left to other rulesets, `enabled: false` turns it off. Matched values are never stored.'
  }
);

let responseCacheRuleValidator = v.object(
  {
    enabled: v.boolean({
      description: 'Answer repeated identical requests from a stored response.'
    }),
    ttl_seconds: v.optional(
      v.number({
        description: 'How long a stored response is served, from 60 seconds to 7 days.',
        modifiers: [v.integer(), v.minValue(60), v.maxValue(7 * 86_400)]
      })
    ),
    scope: v.optional(
      v.enumOf(['token', 'instance'], {
        description:
          'Who shares stored responses: `token` only requests made with the same token, `instance` every token.'
      })
    ),
    enforced: ruleEnforcedValidator
  },
  { description: 'Response caching.' }
);

let promptCachingRuleValidator = v.object(
  {
    mode: v.enumOf(['off', 'auto'], {
      description:
        '`auto` turns on the provider’s prompt caching for requests that do not set it.'
    }),
    affinity: v.optional(
      v.enumOf(['instance', 'token', 'off'], {
        description:
          'Which requests are sent to the same upstream account so they can reuse its prompt cache.'
      })
    ),
    enforced: ruleEnforcedValidator
  },
  { description: 'Provider prompt caching.' }
);

let dataRuleValidator = v.object(
  {
    zdr: v.optional(
      v.object({
        required: v.boolean({
          description:
            'Only route requests to providers that do not retain prompts or responses.'
        }),
        enforced: ruleEnforcedValidator
      }),
      { description: 'Zero data retention.' }
    ),
    content_logging: v.optional(
      v.object({
        enabled: v.boolean({
          description: 'Store request and response bodies with inference logs.'
        }),
        enforced: ruleEnforcedValidator
      }),
      { description: 'Content logging.' }
    )
  },
  { description: 'Data handling.' }
);

export let rulesetConfigValidator = v.object(
  {
    guardrails: v.optional(guardrailsRuleValidator),
    response_cache: v.optional(responseCacheRuleValidator),
    prompt_caching: v.optional(promptCachingRuleValidator),
    data: v.optional(dataRuleValidator)
  },
  {
    description:
      'The rules the ruleset sets. A section that is omitted is left to other rulesets.'
  }
);

export let rulesetConfigUpdateValidator = v.object(
  {
    guardrails: v.optional(v.nullable(guardrailsRuleValidator)),
    response_cache: v.optional(v.nullable(responseCacheRuleValidator)),
    prompt_caching: v.optional(v.nullable(promptCachingRuleValidator)),
    data: v.optional(v.nullable(dataRuleValidator))
  },
  {
    description:
      'The rules to change. Each section you send replaces that section as a whole, `null` removes it, and sections you omit stay as they are.'
  }
);

type GuardrailsRule = NonNullable<ValidationTypeValue<typeof guardrailsRuleValidator>>;

type DataRule = NonNullable<ValidationTypeValue<typeof dataRuleValidator>>;

let required = <T>(value: T | undefined, field: string): T => {
  if (value === undefined) {
    throw new ServiceError(
      badRequestError({ message: `${field} is required when the check is on.` })
    );
  }

  return value;
};

let toCheck = <T extends { enabled: boolean }, R>(
  check: T | null | undefined,
  map: (check: T) => R
) => {
  if (check === undefined || check === null) return undefined;
  if (!check.enabled) return null;

  return map(check);
};

let toGuardrailsRule = (guardrails: GuardrailsRule) => ({
  pii: toCheck(guardrails.pii, check => ({
    input: required(check.input, 'pii.input'),
    output: check.output,
    types: check.types,
    enforced: check.enforced
  })),
  secrets: toCheck(guardrails.secrets, check => ({
    input: required(check.input, 'secrets.input'),
    output: check.output,
    enforced: check.enforced
  })),
  blockedTerms: toCheck(guardrails.blocked_terms, check => ({
    input: required(check.input, 'blocked_terms.input'),
    output: check.output,
    terms: required(check.terms, 'blocked_terms.terms'),
    includeInherited: check.include_inherited,
    enforced: check.enforced
  }))
});

let toDataRule = (data: DataRule) => ({
  zdr: data.zdr,
  contentLogging: data.content_logging
});

let mapSection = <T, R>(value: T | null | undefined, map: (value: T) => R) =>
  value === undefined ? undefined : value === null ? null : map(value);

export let toRulesetConfig = (
  config: ValidationTypeValue<typeof rulesetConfigUpdateValidator> | undefined
) =>
  config && {
    guardrails: mapSection(config.guardrails, toGuardrailsRule),
    responseCache: mapSection(config.response_cache, rule => ({
      enabled: rule.enabled,
      ttlSeconds: rule.ttl_seconds,
      scope: rule.scope,
      enforced: rule.enforced
    })),
    promptCaching: mapSection(config.prompt_caching, rule => ({
      mode: rule.mode,
      affinity: rule.affinity,
      enforced: rule.enforced
    })),
    data: mapSection(config.data, toDataRule)
  };
