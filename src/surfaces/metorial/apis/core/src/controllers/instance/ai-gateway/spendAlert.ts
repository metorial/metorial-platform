import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  aiGatewayConsumerService,
  aiGatewaySpendAlertService,
  type AiGatewaySpendAlert,
  type ScopedInstance
} from '@metorial/module-ai-gateway';
import { aiGatewaySpendAlertPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';

let thresholdsValidator = v.array(
  v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(100)] }),
  {
    description:
      'Percentages of the limit, from 1 to 100, that send a notification. Each one fires at most once per limit window.',
    modifiers: [v.minLength(1), v.maxLength(5)]
  }
);

let notifyAdminsValidator = v.boolean({
  description: 'Whether every admin of the organization is notified. Defaults to true.'
});

let memberIdsValidator = v.array(v.string(), {
  description:
    'Organization members to notify in addition to the admins, by member id. Up to 50, of any role.',
  modifiers: [v.maxLength(50)]
});

let enabledValidator = v.boolean({
  description: 'Whether the alert is evaluated. Defaults to true.'
});

export let aiGatewaySpendAlertGroup = aiGatewayInstanceGroup.use(async ctx => {
  let spendAlert = await aiGatewaySpendAlertService.get({
    instance: ctx.instance,
    spendAlertId: requireParam(ctx.params, 'spendAlertId')
  });

  return { spendAlert };
});

let presentSpendAlerts = async (
  instance: ScopedInstance,
  spendAlerts: AiGatewaySpendAlert[]
) => {
  let [consumers, members] = await Promise.all([
    aiGatewayConsumerService.findForRefs({
      instance,
      refs: spendAlerts.map(spendAlert => spendAlert.consumerRef)
    }),
    aiGatewaySpendAlertService.findMembers({ instance, spendAlerts })
  ]);

  return (spendAlert: AiGatewaySpendAlert) =>
    aiGatewaySpendAlertPresenter.present({
      spendAlert,
      consumer: consumers.get(spendAlert.consumerRef),
      members: members.list(spendAlert.memberRefs)
    });
};

let presentSpendAlert = async (instance: ScopedInstance, spendAlert: AiGatewaySpendAlert) =>
  (await presentSpendAlerts(instance, [spendAlert]))(spendAlert);

export let aiGatewaySpendAlertController = Controller.create(
  {
    name: 'AI gateway spend alerts',
    description:
      'Email and in-app notifications to organization members when spend crosses a share of a spend limit on the instance, a token or a consumer.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/spend-alerts', 'aiGateway.spendAlerts.list'), {
        name: 'List AI gateway spend alerts',
        description: 'Returns a paginated list of spend alerts.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewaySpendAlertPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            token_id: v.optional(
              v.string({ description: "Only alerts on this token's limits" })
            ),
            consumer_id: v.optional(
              v.string({ description: "Only alerts on this consumer's limits" })
            )
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewaySpendAlertService.list({
          instance: ctx.instance,
          tokenId: ctx.query.token_id,
          consumerId: ctx.query.consumer_id
        });
        let list = await paginator.run(ctx.query);
        let present = await presentSpendAlerts(ctx.instance, list.items);

        return Paginator.present(list, present);
      }),

    get: aiGatewaySpendAlertGroup
      .get(
        instancePath('ai-gateway/spend-alerts/:spendAlertId', 'aiGateway.spendAlerts.get'),
        {
          name: 'Get AI gateway spend alert',
          description: 'Retrieves a spend alert by ID.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewaySpendAlertPresenter)
      .do(async ctx => await presentSpendAlert(ctx.instance, ctx.spendAlert)),

    create: aiGatewayInstanceGroup
      .post(instancePath('ai-gateway/spend-alerts', 'aiGateway.spendAlerts.create'), {
        name: 'Create AI gateway spend alert',
        description:
          'Creates a spend alert on a spend limit (metric spend_usd) of the instance, a token or a consumer.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          scope: v.enumOf(['instance', 'token', 'consumer'], {
            description: 'Whose spend limit the alert watches'
          }),
          limit_id: v.string({
            description: 'The id of the spend limit on that scope',
            modifiers: [v.minLength(1)]
          }),
          token_id: v.optional(
            v.string({
              description: 'The token whose limit to watch. Required for scope token.'
            })
          ),
          consumer_id: v.optional(
            v.string({
              description: 'The consumer whose limit to watch. Required for scope consumer.'
            })
          ),
          thresholds: thresholdsValidator,
          notify_admins: v.optional(notifyAdminsValidator),
          member_ids: v.optional(memberIdsValidator),
          enabled: v.optional(enabledValidator)
        })
      )
      .output(aiGatewaySpendAlertPresenter)
      .do(async ctx => {
        let spendAlert = await aiGatewaySpendAlertService.create({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          input: {
            scope: ctx.body.scope,
            limitId: ctx.body.limit_id,
            tokenId: ctx.body.token_id,
            consumerId: ctx.body.consumer_id,
            thresholds: ctx.body.thresholds,
            notifyAdmins: ctx.body.notify_admins,
            memberIds: ctx.body.member_ids,
            enabled: ctx.body.enabled
          }
        });

        return await presentSpendAlert(ctx.instance, spendAlert);
      }),

    update: aiGatewaySpendAlertGroup
      .patch(
        instancePath('ai-gateway/spend-alerts/:spendAlertId', 'aiGateway.spendAlerts.update'),
        {
          name: 'Update AI gateway spend alert',
          description:
            'Updates the thresholds, recipients or enabled state of a spend alert. The scope and limit cannot be changed.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          thresholds: v.optional(thresholdsValidator),
          notify_admins: v.optional(notifyAdminsValidator),
          member_ids: v.optional(memberIdsValidator),
          enabled: v.optional(enabledValidator)
        })
      )
      .output(aiGatewaySpendAlertPresenter)
      .do(async ctx => {
        let spendAlert = await aiGatewaySpendAlertService.update({
          instance: ctx.instance,
          spendAlert: ctx.spendAlert,
          auditScope: ctx.auditScope,
          input: {
            thresholds: ctx.body.thresholds,
            notifyAdmins: ctx.body.notify_admins,
            memberIds: ctx.body.member_ids,
            enabled: ctx.body.enabled
          }
        });

        return await presentSpendAlert(ctx.instance, spendAlert);
      }),

    delete: aiGatewaySpendAlertGroup
      .delete(
        instancePath('ai-gateway/spend-alerts/:spendAlertId', 'aiGateway.spendAlerts.delete'),
        {
          name: 'Delete AI gateway spend alert',
          description: 'Deletes a spend alert. Notifications already sent are kept.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewaySpendAlertPresenter)
      .do(async ctx => {
        let spendAlert = await aiGatewaySpendAlertService.delete({
          instance: ctx.instance,
          spendAlert: ctx.spendAlert,
          auditScope: ctx.auditScope
        });

        return await presentSpendAlert(ctx.instance, spendAlert);
      }),

    test: aiGatewaySpendAlertGroup
      .post(
        instancePath(
          'ai-gateway/spend-alerts/:spendAlertId/test',
          'aiGateway.spendAlerts.test'
        ),
        {
          name: 'Test AI gateway spend alert',
          description:
            'Sends the notification of a spend alert once, marked as a test, to the member making the request only.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewaySpendAlertPresenter)
      .do(async ctx => {
        let spendAlert = await aiGatewaySpendAlertService.sendTest({
          instance: ctx.instance,
          spendAlert: ctx.spendAlert,
          member: ctx.member ?? undefined
        });

        return await presentSpendAlert(ctx.instance, spendAlert);
      })
  }
);
