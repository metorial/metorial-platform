import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { productAssistantConversationSkillService } from '@metorial/module-product-assistant';
import { assistantConversationSkillPresenter } from '@metorial/presenters';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import {
  assistantConversationGroup,
  assistantWritableConversationGroup,
  getAssistantAccess,
  getAssistantScope
} from './context';

export let assistantSkillHandlers = {
  listAssistantConversationSkills: assistantConversationGroup
    .get(
      instancePath(
        'conversations/:assistantConversationId/skills',
        'conversations.skills.list'
      ),
      {
        name: 'List assistant conversation skills',
        description: 'List the skills attached to an assistant conversation.',
        agentAccess: 'deny'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:read',
          'consumer#instance.assistant.conversation:read'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .query('default', Paginator.validate(v.object({})))
    .outputList(assistantConversationSkillPresenter)
    .do(async ctx => {
      let paginator = await productAssistantConversationSkillService.list({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        access: await getAssistantAccess(ctx)
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, conversationSkill =>
        assistantConversationSkillPresenter.present({ conversationSkill })
      );
    }),

  attachAssistantConversationSkill: assistantWritableConversationGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/skills',
        'conversations.skills.attach'
      ),
      {
        name: 'Attach skill to assistant conversation',
        description:
          'Attach a skill you can read to an assistant conversation. The assistant reads attached skills before it starts working.',
        agentAccess: 'deny'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:write',
          'consumer#instance.assistant.conversation:write'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        skill_id: v.string({ description: 'The id of the skill to attach' })
      })
    )
    .output(assistantConversationSkillPresenter)
    .do(async ctx => {
      let conversationSkill = await productAssistantConversationSkillService.attach({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        access: await getAssistantAccess(ctx),
        auditScope: ctx.auditScope,
        skillId: ctx.body.skill_id
      });

      return assistantConversationSkillPresenter.present({ conversationSkill });
    }),

  detachAssistantConversationSkill: assistantWritableConversationGroup
    .delete(
      instancePath(
        'conversations/:assistantConversationId/skills/:skillId',
        'conversations.skills.detach'
      ),
      {
        name: 'Detach skill from assistant conversation',
        description: 'Remove a skill from an assistant conversation.',
        agentAccess: 'deny'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:write',
          'consumer#instance.assistant.conversation:write'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantConversationSkillPresenter)
    .do(async ctx => {
      let conversationSkill = await productAssistantConversationSkillService.detach({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        access: await getAssistantAccess(ctx),
        auditScope: ctx.auditScope,
        skillId: requireParam(ctx.params, 'skillId')
      });

      return assistantConversationSkillPresenter.present({ conversationSkill });
    })
};
