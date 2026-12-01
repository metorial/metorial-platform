import { v } from '@lowerdeck/validation';
import type { AiGatewayGuardrailPolicy } from '@metorial/module-ai-gateway';
import { Presenter } from '@metorial/presenter';
import { aiGatewayGuardrailTestType } from '../../types';

let checks = ['pii', 'secrets', 'blocked_terms'] as const;

let actionDescription =
  'What happens to a request that matches. `block` rejects it, `redact` replaces the value with a placeholder, `flag` only records the match.';

let actionSchema = v.enumOf(['block', 'redact', 'flag'], { description: actionDescription });

let termsActionSchema = v.enumOf(['block', 'flag'], { description: actionDescription });

let outputSchema = v.nullable(
  v.literal('flag', {
    description:
      '`flag` when model responses are scanned and matches recorded. `null` when responses are not scanned.'
  })
);

export let presentAiGatewayGuardrailPolicy = (
  policy: AiGatewayGuardrailPolicy | null | undefined
) =>
  policy
    ? {
        pii: policy.pii
          ? {
              input: policy.pii.input,
              output: policy.pii.output ?? null,
              types: policy.pii.types ?? null
            }
          : null,
        secrets: policy.secrets
          ? { input: policy.secrets.input, output: policy.secrets.output ?? null }
          : null,
        blocked_terms: policy.blockedTerms
          ? {
              input: policy.blockedTerms.input,
              output: policy.blockedTerms.output ?? null,
              terms: policy.blockedTerms.terms
            }
          : null
      }
    : null;

export let aiGatewayGuardrailPolicySchema = (description: string) =>
  v.nullable(
    v.object(
      {
        pii: v.nullable(
          v.object({
            input: actionSchema,
            output: outputSchema,
            types: v.nullable(
              v.array(
                v.enumOf(['email', 'phone', 'credit_card', 'iban', 'ssn', 'ip_address'], {
                  description: 'Kind of personal data.'
                }),
                { description: 'Kinds of personal data looked for. `null` for all of them.' }
              )
            )
          }),
          { description: 'Personal data check. `null` when off.' }
        ),
        secrets: v.nullable(
          v.object({
            input: actionSchema,
            output: outputSchema
          }),
          { description: 'Credentials check. `null` when off.' }
        ),
        blocked_terms: v.nullable(
          v.object({
            input: termsActionSchema,
            output: outputSchema,
            terms: v.array(v.string(), {
              description: 'Words or phrases looked for, matched as whole words ignoring case.'
            })
          }),
          { description: 'Blocked terms check. `null` when off.' }
        )
      },
      { description }
    )
  );

export let aiGatewayGuardrailMatchesSchema = v.array(
  v.object({
    check: v.enumOf([...checks], { description: 'Check that matched.' }),
    type: v.string({
      description:
        'Kind of value, such as `email` or `openai_key`. `term` for blocked terms, which are not named.'
    }),
    direction: v.enumOf(['input', 'output'], {
      description: '`input` for the request, `output` for the model response.'
    }),
    action: v.enumOf(['block', 'redact', 'flag'], { description: 'What was done.' }),
    count: v.number({ description: 'How many values of this kind matched.' })
  }),
  { description: 'Matches grouped by check, kind of value, direction and action.' }
);

export let v1AiGatewayGuardrailTestPresenter = Presenter.create(aiGatewayGuardrailTestType)
  .presenter(async ({ test }) => ({
    object: 'ai_gateway.guardrail_test' as const,

    blocked: test.blocked,
    matches: test.matches.map(match => ({
      check: match.check,
      type: match.type,
      action: match.action,
      start: match.start,
      end: match.end
    })),
    redacted_text: test.redactedText,
    truncated: test.truncated
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.guardrail_test', {
        description: 'String representing the object’s type.'
      }),

      blocked: v.boolean({
        description: 'Whether a request with this text would be rejected.'
      }),
      matches: v.array(
        v.object({
          check: v.enumOf([...checks], { description: 'Check that matched.' }),
          type: v.string({
            description:
              'Kind of value, such as `email` or `openai_key`. `term` for blocked terms.'
          }),
          action: v.enumOf(['block', 'redact', 'flag'], {
            description: 'What the policy does with the match.'
          }),
          start: v.number({
            description: 'Offset of the first matched character, in UTF-16 code units.'
          }),
          end: v.number({
            description: 'Offset after the last matched character, in UTF-16 code units.'
          })
        }),
        { description: 'Every match, in the order it appears in the text.' }
      ),
      redacted_text: v.string({
        description:
          'The text as the model would see it, with `redact` matches replaced by placeholders such as `[EMAIL_1]`.'
      }),
      truncated: v.boolean({
        description: 'Whether the text was too long to scan completely.'
      })
    })
  )
  .build();
