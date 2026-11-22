import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantConversationSkillType } from '../../types';

export let v1AssistantConversationSkillPresenter = Presenter.create(
  assistantConversationSkillType
)
  .presenter(async ({ conversationSkill }) => ({
    object: 'assistant.conversation_skill' as const,
    id: conversationSkill.id,
    skill_id: conversationSkill.skill.id,
    name: conversationSkill.skill.name,
    description: conversationSkill.skill.description ?? null,
    available: conversationSkill.available,
    created_at: conversationSkill.createdAt
  }))
  .schema(
    v.object({
      object: v.literal('assistant.conversation_skill'),
      id: v.string({
        description: 'The id of the attachment of the skill to the conversation'
      }),
      skill_id: v.string({ description: 'The id of the attached skill' }),
      name: v.string({ description: 'The name of the skill' }),
      description: v.nullable(v.string({ description: 'The description of the skill' })),
      available: v.boolean({
        description:
          'Whether the assistant can use the skill. False when the skill was deleted or you can no longer read it'
      }),
      created_at: v.date({ description: 'When the skill was attached to the conversation' })
    })
  )
  .build();
