import { v } from '@lowerdeck/validation';
import { aiGatewayGuardrailService } from '@metorial/module-ai-gateway';
import { aiGatewayGuardrailTestPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { checkAccess } from '../../../middleware/checkAccess';
import { hasFlags } from '../../../middleware/hasFlags';
import { instancePath } from '../../../middleware/instanceGroup';
import { aiGatewayInstanceGroup, aiGatewayReadScopes } from './_middleware';
import { guardrailPolicyValidator, toGuardrailPolicy } from './_validators';

export let aiGatewayGuardrailController = Controller.create(
  {
    name: 'AI Gateway Guardrails',
    description:
      'Guardrails are checks the AI gateway runs on every request, which block, redact or flag personal data, credentials and terms you list. They are set in the AI gateway configuration and can be overridden per token.'
  },
  {
    test: aiGatewayInstanceGroup
      .post(instancePath('ai-gateway/guardrails/test', 'aiGateway.guardrails.test'), {
        name: 'Test AI gateway guardrails',
        description:
          "Runs guardrails on a text and returns what they would do to a request containing it. Nothing is sent to a model or logged. Uses the instance's guardrails unless a policy is given."
      })
      .use(hasFlags(['ai-gateway-guardrails']))
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .body(
        'default',
        v.object({
          text: v.string({
            description: 'Text to check, up to 100,000 characters.',
            modifiers: [v.maxLength(100_000)]
          }),
          policy: v.optional(guardrailPolicyValidator)
        })
      )
      .output(aiGatewayGuardrailTestPresenter)
      .do(async ctx => {
        let test = await aiGatewayGuardrailService.test({
          instance: ctx.instance,
          input: {
            text: ctx.body.text,
            policy: ctx.body.policy && toGuardrailPolicy(ctx.body.policy)
          }
        });

        return aiGatewayGuardrailTestPresenter.present({ test });
      })
  }
);
