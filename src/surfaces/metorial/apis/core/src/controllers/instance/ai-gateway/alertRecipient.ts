import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  aiGatewayAlertRecipientService,
  type AiGatewayAlertRecipient,
  type ScopedInstance
} from '@metorial/module-ai-gateway';
import { aiGatewayAlertRecipientPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess, hasAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';
import { idFilter } from './_filters';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';

export let aiGatewayAlertRecipientGroup = aiGatewayInstanceGroup.use(async ctx => {
  let recipient = await aiGatewayAlertRecipientService.get({
    instance: ctx.instance,
    alertRecipientId: requireParam(ctx.params, 'alertRecipientId')
  });

  return { recipient };
});

let presentRecipients = async (
  instance: ScopedInstance,
  recipients: AiGatewayAlertRecipient[]
) => {
  let members = await aiGatewayAlertRecipientService.findMembers({ instance, recipients });

  return (recipient: AiGatewayAlertRecipient) =>
    aiGatewayAlertRecipientPresenter.present({
      recipient,
      member: members.list([recipient.memberRef])[0] ?? null
    });
};

let presentRecipient = async (instance: ScopedInstance, recipient: AiGatewayAlertRecipient) =>
  (await presentRecipients(instance, [recipient]))(recipient);

export let aiGatewayAlertRecipientController = Controller.create(
  {
    name: 'AI Gateway Alert Recipients',
    description:
      'An alert recipient subscribes an organization member to one limit alert, or to every alert of the instance. Members of any role can be recipients.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/alert-recipients', 'aiGateway.alertRecipients.list'), {
        name: 'List AI gateway alert recipients',
        description:
          'Returns a paginated list of alert recipients. Without `all_alerts`, only recipients of a single alert are returned.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayAlertRecipientPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            id: idFilter('Only recipients with one of these IDs.'),
            limit_alert_id: idFilter('Only recipients of one of these limit alerts.'),
            member_id: idFilter('Only subscriptions of one of these members.'),
            all_alerts: v.optional(
              v.boolean({
                description:
                  'Only members subscribed to every alert of the instance. Cannot be combined with `limit_alert_id`.'
              })
            )
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayAlertRecipientService.list({
          instance: ctx.instance,
          ids: normalizeArrayParam(ctx.query.id),
          limitAlertIds: normalizeArrayParam(ctx.query.limit_alert_id),
          memberIds: normalizeArrayParam(ctx.query.member_id),
          allAlerts: ctx.query.all_alerts
        });
        let list = await paginator.run(ctx.query);
        let present = await presentRecipients(ctx.instance, list.items);

        return Paginator.present(list, present);
      }),

    create: aiGatewayInstanceGroup
      .post(instancePath('ai-gateway/alert-recipients', 'aiGateway.alertRecipients.create'), {
        name: 'Create AI gateway alert recipient',
        description:
          'Subscribes a member to a limit alert, or to every alert of the instance when `limit_alert_id` is omitted. Fails with a conflict when the member is already subscribed.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          member_id: v.string({
            description:
              'Organization member to notify. Any active member can be a recipient.',
            modifiers: [v.minLength(1)]
          }),
          limit_alert_id: v.optional(
            v.string({
              description:
                'Limit alert the member receives. Omit to subscribe the member to every alert of the instance, including alerts created later.'
            })
          )
        })
      )
      .output(aiGatewayAlertRecipientPresenter)
      .do(async ctx => {
        let recipient = await aiGatewayAlertRecipientService.create({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          createdByMemberId: ctx.member?.id,
          input: { memberId: ctx.body.member_id, limitAlertId: ctx.body.limit_alert_id }
        });

        return await presentRecipient(ctx.instance, recipient);
      }),

    delete: aiGatewayAlertRecipientGroup
      .delete(
        instancePath(
          'ai-gateway/alert-recipients/:alertRecipientId',
          'aiGateway.alertRecipients.delete'
        ),
        {
          name: 'Delete AI gateway alert recipient',
          description:
            'Permanently deletes an alert recipient, so the member stops receiving the alert. Members can delete their own recipients with read access.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .use(async ctx => {
        let isOwn = !!ctx.member && ctx.member.id == ctx.recipient.memberRef;
        if (isOwn || (await hasAccess(ctx, { possibleScopes: [...aiGatewayWriteScopes] }))) {
          return {};
        }

        throw new ServiceError(
          forbiddenError({
            message: 'Removing the alerts of another member needs write access.'
          })
        );
      })
      .output(aiGatewayAlertRecipientPresenter)
      .do(async ctx => {
        let recipient = await aiGatewayAlertRecipientService.delete({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          recipient: ctx.recipient
        });

        return await presentRecipient(ctx.instance, recipient);
      })
  }
);
