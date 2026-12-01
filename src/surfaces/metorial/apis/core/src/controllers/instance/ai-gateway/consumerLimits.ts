import { v } from '@lowerdeck/validation';
import { aiGatewayConsumerLimitsService } from '@metorial/module-ai-gateway';
import { aiGatewayConsumerLimitsPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';
import { limitsValidator } from './_validators';

export let aiGatewayConsumerLimitsController = Controller.create(
  {
    name: 'AI gateway consumer limits',
    description:
      'Limits on one consumer across all of its tokens. Every token created for the consumer counts towards the same limits, in addition to its own.'
  },
  {
    get: aiGatewayInstanceGroup
      .get(
        instancePath(
          'ai-gateway/consumers/:consumerId/limits',
          'aiGateway.consumerLimits.get'
        ),
        {
          name: 'Get AI gateway consumer limits',
          description: "Retrieves a consumer's limits with their usage in the current window."
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayConsumerLimitsPresenter)
      .do(async ctx => {
        let consumerLimits = await aiGatewayConsumerLimitsService.get({
          instance: ctx.instance,
          consumerId: requireParam(ctx.params, 'consumerId')
        });

        return aiGatewayConsumerLimitsPresenter.present({ consumerLimits });
      }),

    update: aiGatewayInstanceGroup
      .put(
        instancePath(
          'ai-gateway/consumers/:consumerId/limits',
          'aiGateway.consumerLimits.update'
        ),
        {
          name: 'Update AI gateway consumer limits',
          description:
            "Replaces a consumer's limits. Removing a limit deletes the spend alerts on it."
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body('default', v.object({ limits: limitsValidator }))
      .output(aiGatewayConsumerLimitsPresenter)
      .do(async ctx => {
        let consumerLimits = await aiGatewayConsumerLimitsService.set({
          instance: ctx.instance,
          consumerId: requireParam(ctx.params, 'consumerId'),
          auditScope: ctx.auditScope,
          limits: ctx.body.limits
        });

        return aiGatewayConsumerLimitsPresenter.present({ consumerLimits });
      })
  }
);
