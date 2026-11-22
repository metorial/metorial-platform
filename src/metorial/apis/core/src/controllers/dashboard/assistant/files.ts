import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { productAssistantActorFileService } from '@metorial/module-product-assistant';
import { assistantFilePresenter } from '@metorial/presenters';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import { assistantGroup, getAssistantScope } from './context';

export let assistantFileHandlers = {
  listAssistantFiles: assistantGroup
    .get(instancePath('assistants/:assistantId/files', 'assistants.files.list'), {
      name: 'List assistant files',
      description: 'List the files the assistant keeps for you.'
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
    .query(
      'default',
      Paginator.validate(
        v.object({
          area: v.optional(v.enumOf(['workspace', 'memories']))
        })
      )
    )
    .outputList(assistantFilePresenter)
    .do(async ctx => {
      let paginator = await productAssistantActorFileService.list({
        assistant: ctx.assistant,
        actor: getAssistantScope(ctx).actor,
        area: ctx.query.area
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, file =>
        assistantFilePresenter.present({ assistant: ctx.assistant, file })
      );
    }),

  getAssistantFile: assistantGroup
    .get(
      instancePath('assistants/:assistantId/files/:assistantFileId', 'assistants.files.get'),
      {
        name: 'Get assistant file',
        description: 'Get a file the assistant keeps for you, including its text content.'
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
    .output(assistantFilePresenter)
    .do(async ctx => {
      let file = await productAssistantActorFileService.get({
        assistant: ctx.assistant,
        actor: getAssistantScope(ctx).actor,
        fileId: requireParam(ctx.params, 'assistantFileId')
      });

      return assistantFilePresenter.present({ assistant: ctx.assistant, file });
    }),

  deleteAssistantFile: assistantGroup
    .delete(
      instancePath(
        'assistants/:assistantId/files/:assistantFileId',
        'assistants.files.delete'
      ),
      {
        name: 'Delete assistant file',
        description: 'Delete a file the assistant keeps for you.'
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
    .output(assistantFilePresenter)
    .do(async ctx => {
      let file = await productAssistantActorFileService.delete({
        assistant: ctx.assistant,
        actor: getAssistantScope(ctx).actor,
        fileId: requireParam(ctx.params, 'assistantFileId'),
        auditScope: ctx.auditScope
      });

      return assistantFilePresenter.present({ assistant: ctx.assistant, file });
    })
};
