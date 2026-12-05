import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import type { AiGatewayAlertMember } from '@metorial/module-ai-gateway';
import { aiGatewayAlertRecipientType } from '../../types';

export let presentAiGatewayMemberPreview = (member: AiGatewayAlertMember) => ({
  object: 'organization.member#preview' as const,
  id: member.id,
  name: member.name,
  email: member.email,
  role: member.role
});

export let aiGatewayMemberPreviewSchema = (description?: string) =>
  v.object(
    {
      object: v.literal('organization.member#preview', {
        description: 'String representing the object’s type.'
      }),
      id: v.string({ description: 'Unique ID.', examples: ['mem_0mabc123'] }),
      name: v.string({ description: 'Display name.' }),
      email: v.string({ description: 'Email address of the member.' }),
      role: v.enumOf(['admin', 'member'], {
        description:
          'Role of the member in the organization. It does not affect whether the member can receive alerts.'
      })
    },
    description ? { description } : undefined
  );

export let v1AiGatewayAlertRecipientPresenter = Presenter.create(aiGatewayAlertRecipientType)
  .presenter(async ({ recipient, member }) => ({
    object: 'ai_gateway.alert_recipient' as const,

    id: recipient.id,
    limit_alert_id: recipient.limitAlertId,
    member: member ? presentAiGatewayMemberPreview(member) : null,

    created_at: recipient.createdAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.alert_recipient', {
        description: 'String representing the object’s type.'
      }),

      id: v.string({ description: 'Unique ID.', examples: ['agar_0mabc123'] }),
      limit_alert_id: v.nullable(
        v.string({
          description:
            'Alert the member receives. `null` when the member receives every alert of the instance.',
          examples: ['agla_0mabc123']
        })
      ),
      member: v.nullable(
        aiGatewayMemberPreviewSchema(
          'Member who receives the alert. `null` when the member is no longer active in the organization.'
        )
      ),

      created_at: v.date({ description: 'Creation time.' })
    })
  )
  .build();
