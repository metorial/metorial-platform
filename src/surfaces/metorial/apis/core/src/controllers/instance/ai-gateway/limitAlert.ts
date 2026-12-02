import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  aiGatewayAlertRecipientService,
  aiGatewayConsumerService,
  aiGatewayLimitAlertService,
  type AiGatewayLimitAlert,
  type ScopedInstance
} from '@metorial/module-ai-gateway';
import { aiGatewayLimitAlertPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';
import { limitNameValidator } from './_validators';

let limitScopes = ['instance', 'token', 'consumer'] as const;

let thresholdsValidator = v.array(
  v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(100)] }),
  {
    description:
      'Percentages of the limit, from 1 to 100, that send a notification. Each one fires at most once per limit window.',
    modifiers: [v.minLength(1), v.maxLength(5)]
  }
);

let enabledValidator = v.boolean({
  description: 'Whether the alert is evaluated. Defaults to `true`.'
});

export let aiGatewayLimitAlertGroup = aiGatewayInstanceGroup.use(async ctx => {
  let limitAlert = await aiGatewayLimitAlertService.get({
    instance: ctx.instance,
    limitAlertId: requireParam(ctx.params, 'limitAlertId')
  });

  return { limitAlert };
});

let presentLimitAlerts = async (
  instance: ScopedInstance,
  limitAlerts: AiGatewayLimitAlert[]
) => {
  let [consumers, members, hasInstanceRecipients] = await Promise.all([
    aiGatewayConsumerService.findForRefs({
      instance,
      refs: limitAlerts.map(limitAlert => limitAlert.limit.consumerRef)
    }),
    aiGatewayLimitAlertService.findMembers({ instance, limitAlerts }),
    aiGatewayAlertRecipientService.hasInstanceRecipients({ instance })
  ]);

  return (limitAlert: AiGatewayLimitAlert) =>
    aiGatewayLimitAlertPresenter.present({
      limitAlert,
      consumer: consumers.get(limitAlert.limit.consumerRef),
      members: members.list(limitAlert.memberRefs),
      status: aiGatewayLimitAlertService.status({ limitAlert, hasInstanceRecipients })
    });
};

let presentLimitAlert = async (instance: ScopedInstance, limitAlert: AiGatewayLimitAlert) =>
  (await presentLimitAlerts(instance, [limitAlert]))(limitAlert);

export let aiGatewayLimitAlertController = Controller.create(
  {
    name: 'AI Gateway Limit Alerts',
    description:
      'A limit alert notifies organization members when usage crosses a share of a limit. It belongs to one limit, and members of any role can receive it.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/limit-alerts', 'aiGateway.limitAlerts.list'), {
        name: 'List AI gateway limit alerts',
        description:
          'Returns a paginated list of limit alerts. Without `scope`, `token_id`, `consumer_id` or `limit_id`, only alerts on limits that apply to everyone in the instance are returned.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayLimitAlertPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            limit_id: v.optional(v.string({ description: 'Only alerts on this limit.' })),
            scope: v.optional(
              v.union([v.enumOf(limitScopes), v.array(v.enumOf(limitScopes))]),
              {
                description:
                  'Only alerts on limits of one of these scopes. Combine scopes to list alerts on several kinds of limit at once.'
              }
            ),
            token_id: v.optional(
              v.string({
                description:
                  'Only alerts on limits that count this token. Implies `scope` `token` when `scope` is omitted.'
              })
            ),
            consumer_id: v.optional(
              v.string({
                description:
                  'Only alerts on limits that count this consumer. Implies `scope` `consumer` when `scope` is omitted.'
              })
            ),
            enabled: v.optional(
              v.boolean({ description: 'Only alerts that are enabled or disabled.' })
            ),
            member_id: v.optional(
              v.string({
                description:
                  'Only alerts this member receives, either directly or through a subscription to every alert of the instance.'
              })
            ),
            id: v.optional(v.union([v.string(), v.array(v.string())]), {
              description: 'Only alerts with one of these IDs.'
            })
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayLimitAlertService.list({
          instance: ctx.instance,
          scopes: normalizeArrayParam(ctx.query.scope),
          limitId: ctx.query.limit_id,
          tokenId: ctx.query.token_id,
          consumerId: ctx.query.consumer_id,
          enabled: ctx.query.enabled,
          memberId: ctx.query.member_id,
          ids: normalizeArrayParam(ctx.query.id)
        });
        let list = await paginator.run(ctx.query);
        let present = await presentLimitAlerts(ctx.instance, list.items);

        return Paginator.present(list, present);
      }),

    get: aiGatewayLimitAlertGroup
      .get(
        instancePath('ai-gateway/limit-alerts/:limitAlertId', 'aiGateway.limitAlerts.get'),
        {
          name: 'Get AI gateway limit alert',
          description: 'Retrieves a limit alert.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayLimitAlertPresenter)
      .do(async ctx => await presentLimitAlert(ctx.instance, ctx.limitAlert)),

    create: aiGatewayInstanceGroup
      .post(instancePath('ai-gateway/limit-alerts', 'aiGateway.limitAlerts.create'), {
        name: 'Create AI gateway limit alert',
        description:
          'Creates a limit alert on a limit. The scope, token and consumer of the alert come from the limit.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          limit_id: v.string({
            description: 'Limit the alert watches. Cannot be changed afterwards.',
            modifiers: [v.minLength(1)]
          }),
          name: v.optional(limitNameValidator),
          thresholds: thresholdsValidator,
          enabled: v.optional(enabledValidator),
          member_ids: v.optional(
            v.array(v.string(), {
              description:
                'Organization members who receive this alert, by member ID. Up to 50, of any role. Add more with the alert recipients endpoints.',
              modifiers: [v.maxLength(50)]
            })
          )
        })
      )
      .output(aiGatewayLimitAlertPresenter)
      .do(async ctx => {
        let limitAlert = await aiGatewayLimitAlertService.create({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          member: ctx.member ?? undefined,
          input: {
            limitId: ctx.body.limit_id,
            name: ctx.body.name,
            thresholds: ctx.body.thresholds,
            enabled: ctx.body.enabled,
            memberIds: ctx.body.member_ids
          }
        });

        return await presentLimitAlert(ctx.instance, limitAlert);
      }),

    update: aiGatewayLimitAlertGroup
      .patch(
        instancePath('ai-gateway/limit-alerts/:limitAlertId', 'aiGateway.limitAlerts.update'),
        {
          name: 'Update AI gateway limit alert',
          description:
            'Updates a limit alert. Omitted fields keep their current value. The limit cannot be changed, and recipients are managed with the alert recipients endpoints.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          name: v.optional(
            v.nullable(limitNameValidator, {
              description: 'Display name. Pass `null` to remove the name.'
            })
          ),
          thresholds: v.optional(thresholdsValidator),
          enabled: v.optional(enabledValidator)
        })
      )
      .output(aiGatewayLimitAlertPresenter)
      .do(async ctx => {
        let limitAlert = await aiGatewayLimitAlertService.update({
          instance: ctx.instance,
          limitAlert: ctx.limitAlert,
          auditScope: ctx.auditScope,
          input: {
            name: ctx.body.name,
            thresholds: ctx.body.thresholds,
            enabled: ctx.body.enabled
          }
        });

        return await presentLimitAlert(ctx.instance, limitAlert);
      }),

    delete: aiGatewayLimitAlertGroup
      .delete(
        instancePath('ai-gateway/limit-alerts/:limitAlertId', 'aiGateway.limitAlerts.delete'),
        {
          name: 'Delete AI gateway limit alert',
          description:
            'Permanently deletes a limit alert and its recipients. Notifications already sent are kept.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewayLimitAlertPresenter)
      .do(async ctx => {
        let limitAlert = await aiGatewayLimitAlertService.delete({
          instance: ctx.instance,
          limitAlert: ctx.limitAlert,
          auditScope: ctx.auditScope
        });

        return await presentLimitAlert(ctx.instance, limitAlert);
      }),

    test: aiGatewayLimitAlertGroup
      .post(
        instancePath(
          'ai-gateway/limit-alerts/:limitAlertId/test',
          'aiGateway.limitAlerts.test'
        ),
        {
          name: 'Test AI gateway limit alert',
          description:
            'Sends the notification of a limit alert once, marked as a test, to the member making the request only. Calling it again within a minute is rejected.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewayLimitAlertPresenter)
      .do(async ctx => {
        let limitAlert = await aiGatewayLimitAlertService.sendTest({
          instance: ctx.instance,
          limitAlert: ctx.limitAlert,
          member: ctx.member ?? undefined
        });

        return await presentLimitAlert(ctx.instance, limitAlert);
      })
  }
);
