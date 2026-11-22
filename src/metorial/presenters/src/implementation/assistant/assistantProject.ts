import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantProjectType } from '../../types';

export let v1AssistantProjectPresenter = Presenter.create(assistantProjectType)
  .presenter(async ({ assistantProject }) => ({
    object: 'assistant.project' as const,
    id: assistantProject.id,
    status: assistantProject.status,
    name: assistantProject.name,
    description: assistantProject.description ?? null,
    instructions: assistantProject.instructions ?? null,
    counts: {
      conversations: assistantProject.counts.conversations,
      files: assistantProject.counts.files,
      skills: assistantProject.counts.skills,
      workspace_files: assistantProject.counts.workspaceFiles,
      memory_files: assistantProject.counts.memoryFiles
    },
    created_at: assistantProject.createdAt,
    updated_at: assistantProject.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('assistant.project'),
      id: v.string({ description: 'The id of the project' }),
      status: v.enumOf(['active', 'deleting'], {
        description: 'Whether the project is active or being deleted'
      }),
      name: v.string({ description: 'The name of the project' }),
      description: v.nullable(v.string({ description: 'The description of the project' })),
      instructions: v.nullable(
        v.string({
          description:
            'Instructions the assistant follows in every conversation of the project'
        })
      ),
      counts: v.object(
        {
          conversations: v.number({
            description: 'The number of conversations in the project'
          }),
          files: v.number({ description: 'The number of files added to the project' }),
          skills: v.number({ description: 'The number of skills attached to the project' }),
          workspace_files: v.number({
            description: 'The number of files in the shared project workspace'
          }),
          memory_files: v.number({ description: 'The number of project memory files' })
        },
        { description: 'Counts of what the project contains' }
      ),
      created_at: v.date({ description: 'When the project was created' }),
      updated_at: v.date({ description: 'When the project was last updated' })
    })
  )
  .build();
