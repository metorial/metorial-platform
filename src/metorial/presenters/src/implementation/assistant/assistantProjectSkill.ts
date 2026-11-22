import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantProjectSkillType } from '../../types';

export let v1AssistantProjectSkillPresenter = Presenter.create(assistantProjectSkillType)
  .presenter(async ({ projectSkill }) => ({
    object: 'assistant.project_skill' as const,
    id: projectSkill.id,
    skill: {
      id: projectSkill.skill.id,
      name: projectSkill.skill.name,
      slug: projectSkill.skill.slug ?? null,
      description: projectSkill.skill.description ?? null
    },
    available: projectSkill.available,
    created_at: projectSkill.createdAt
  }))
  .schema(
    v.object({
      object: v.literal('assistant.project_skill'),
      id: v.string({ description: 'The id of the attachment of the skill to the project' }),
      skill: v.object(
        {
          id: v.string({ description: 'The id of the skill' }),
          name: v.string({ description: 'The name of the skill' }),
          slug: v.nullable(v.string({ description: 'The slug of the skill' })),
          description: v.nullable(v.string({ description: 'The description of the skill' }))
        },
        { description: 'The attached skill' }
      ),
      available: v.boolean({
        description:
          'Whether the assistant can use the skill. False when the skill was deleted or you can no longer read it'
      }),
      created_at: v.date({ description: 'When the skill was attached to the project' })
    })
  )
  .build();
