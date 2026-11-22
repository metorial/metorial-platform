import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantPreferenceType } from '../../types';

export let v1AssistantPreferencePresenter = Presenter.create(assistantPreferenceType)
  .presenter(async ({ assistant, preference }) => ({
    object: 'assistant.preference' as const,
    assistant_id: assistant.id,
    write_approval: preference.writeApproval,
    updated_at: preference.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('assistant.preference'),
      assistant_id: v.string(),
      write_approval: v.enumOf(['ask', 'allow_all'], {
        description:
          'Whether the assistant asks before making changes (ask) or makes them without asking (allow_all)'
      }),
      updated_at: v.nullable(v.date())
    })
  )
  .build();
