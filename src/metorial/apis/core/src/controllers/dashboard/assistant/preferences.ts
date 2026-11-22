import { v } from '@lowerdeck/validation';
import { productAssistantActorPreferenceService } from '@metorial/module-product-assistant';
import { assistantPreferencePresenter } from '@metorial/presenters';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import { assistantGroup, getAssistantScope } from './context';

export let assistantPreferenceHandlers = {
  getAssistantPreferences: assistantGroup
    .get(instancePath('assistants/:assistantId/preferences', 'assistants.preferences.get'), {
      name: 'Get assistant preferences',
      description: 'Get your preferences for an assistant.'
    })
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:read',
          'consumer#instance.assistant.conversation:read'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantPreferencePresenter)
    .do(async ctx => {
      let preference = await productAssistantActorPreferenceService.get({
        assistant: ctx.assistant,
        actor: getAssistantScope(ctx).actor
      });

      return assistantPreferencePresenter.present({
        assistant: ctx.assistant,
        preference
      });
    }),

  updateAssistantPreferences: assistantGroup
    .patch(
      instancePath('assistants/:assistantId/preferences', 'assistants.preferences.update'),
      {
        name: 'Update assistant preferences',
        description: 'Update your preferences for an assistant.'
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
        write_approval: v.enumOf(['ask', 'allow_all'], {
          description:
            'Whether the assistant asks before making changes (ask) or makes them without asking (allow_all)'
        })
      })
    )
    .output(assistantPreferencePresenter)
    .do(async ctx => {
      let preference = await productAssistantActorPreferenceService.update({
        assistant: ctx.assistant,
        actor: getAssistantScope(ctx).actor,
        writeApproval: ctx.body.write_approval,
        auditScope: ctx.auditScope
      });

      return assistantPreferencePresenter.present({
        assistant: ctx.assistant,
        preference
      });
    })
};
