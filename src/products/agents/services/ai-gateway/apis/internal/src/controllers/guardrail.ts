import { v } from '@lowerdeck/validation';
import { guardrailService } from '@mtsrc/ai-gateway-module-guardrails';
import { guardrailPolicySchema, resolveInstanceSettings } from '@mtsrc/ai-gateway-spec';
import { app, instanceApp } from './_app';

export let guardrailController = app.controller({
  test: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        text: v.string({ modifiers: [v.maxLength(100_000)] }),
        policy: v.optional(guardrailPolicySchema)
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#guardrail_test',
      ...guardrailService.test({
        text: ctx.input.text,
        policy: ctx.input.policy ?? resolveInstanceSettings(ctx.instance.settings).guardrails
      })
    }))
});
