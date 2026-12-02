import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { aiGatewayLimitAlertTriggerService } from '@metorial/module-ai-gateway';
import { aiGatewayLimitAlertTriggerPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { dateFilterValidator } from '../../../lib/dateFilter';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { aiGatewayInstanceGroup, aiGatewayReadScopes } from './_middleware';
import { idFilter } from './_filters';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';

export let aiGatewayLimitAlertTriggerController = Controller.create(
  {
    name: 'AI Gateway Limit Alert Triggers',
    description:
      'A limit alert trigger records one time a limit alert crossed a threshold, and whether its notification was delivered. Triggers are kept for 90 days.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(
        instancePath('ai-gateway/limit-alert-triggers', 'aiGateway.limitAlertTriggers.list'),
        {
          name: 'List AI gateway limit alert triggers',
          description:
            'Returns a paginated list of limit alert triggers, newest first unless you change the order.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayLimitAlertTriggerPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            id: idFilter('Only triggers with one of these IDs.'),
            limit_alert_id: idFilter('Only triggers of one of these limit alerts.'),
            delivered: v.optional(
              v.boolean({
                description:
                  'Only triggers whose delivery has finished (`true`) or is still pending (`false`).'
              })
            ),
            created_at: dateFilterValidator('trigger creation time')
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayLimitAlertTriggerService.list({
          instance: ctx.instance,
          ids: normalizeArrayParam(ctx.query.id),
          limitAlertIds: normalizeArrayParam(ctx.query.limit_alert_id),
          delivered: ctx.query.delivered,
          from: ctx.query.created_at?.gt,
          to: ctx.query.created_at?.lt
        });
        let list = await paginator.run(ctx.query);

        return Paginator.present(list, trigger =>
          aiGatewayLimitAlertTriggerPresenter.present({ trigger })
        );
      })
  }
);
