import { v, type ValidationTypeValue } from '@lowerdeck/validation';

export let limitsValidator = v.array(
  v.object({
    id: v.optional(
      v.string({
        description:
          'Identifies the limit within the list: up to 32 lowercase letters, digits, `_` or `-`. Send the existing id to keep a limit, its usage and its spend alerts; omit it to create a new limit.',
        modifiers: [v.regex(/^[a-z0-9_-]{1,32}$/)]
      })
    ),
    metric: v.enumOf(['requests', 'tokens', 'spend_usd'], {
      description: 'What the limit counts. spend_usd counts what Metorial bills for requests.'
    }),
    amount: v.number({
      description: 'The most that can be used per interval',
      modifiers: [v.positive()]
    }),
    interval: v.enumOf(['1m', '1h', '1d', '1mo'], {
      description: 'The window the amount applies to'
    }),
    mode: v.enumOf(['enforce', 'monitor'], {
      description:
        '`enforce` rejects requests once the amount is reached. `monitor` only counts usage, e.g. as a budget for spend alerts, and never rejects.'
    })
  }),
  {
    description:
      'Limits on usage per window. Replaces the existing limits when updated, and removing a limit deletes its spend alerts.',
    modifiers: [v.maxLength(12)]
  }
);

export let allowedModelsValidator = v.array(
  v.string({ modifiers: [v.minLength(1), v.maxLength(200)] }),
  {
    description:
      'Models and virtual models the token can call, by slug. An empty list allows every model.',
    modifiers: [v.maxLength(200)]
  }
);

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
