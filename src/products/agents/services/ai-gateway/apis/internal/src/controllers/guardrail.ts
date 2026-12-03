import { v } from '@lowerdeck/validation';
import { rulesetAssignmentService } from '@mtsrc/ai-gateway-module-access';
import { guardrailService } from '@mtsrc/ai-gateway-module-guardrails';
import { guardrailPolicySchema } from '@mtsrc/ai-gateway-spec';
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
    .do(async ctx => {
      let policy =
        ctx.input.policy ??
        (
          await rulesetAssignmentService.effectiveRules({
            instance: ctx.instance,
            subject: { kind: 'instance' }
          })
        ).guardrails?.policy ??
        null;

      return {
        object: 'ai_gateway#guardrail_test',
        ...guardrailService.test({ text: ctx.input.text, policy })
      };
    })
});
