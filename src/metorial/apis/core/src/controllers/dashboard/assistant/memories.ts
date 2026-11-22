import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { productAssistantScopedFileService } from '@metorial/module-product-assistant';
import { assistantScopedFilePresenter } from '@metorial/presenters';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import { assistantInstanceGroup, getAssistantScope } from './context';

let readMemories = checkAccess({
  possibleScopes: [
    'instance.assistant.conversation:read',
    'consumer#instance.assistant.conversation:read'
  ]
});

let writeMemories = checkAccess({
  possibleScopes: [
    'instance.assistant.conversation:write',
    'consumer#instance.assistant.conversation:write'
  ]
});

export let assistantMemoryHandlers = {
  listAssistantMemories: assistantInstanceGroup
    .get(instancePath('memories', 'memories.list'), {
      name: 'List assistant memories',
      description: 'List the personal memory files the assistant keeps for you.',
      agentAccess: 'deny'
    })
    .use(readMemories)
    .use(requireConsumerTokenForPublishableKey())
    .query('default', Paginator.validate(v.object({})))
    .outputList(assistantScopedFilePresenter)
    .do(async ctx => {
      let paginator = await productAssistantScopedFileService.listForActor({
        actor: getAssistantScope(ctx).actor
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, scopedFile =>
        assistantScopedFilePresenter.present({ scopedFile })
      );
    }),

  getAssistantMemory: assistantInstanceGroup
    .get(instancePath('memories/:assistantScopedFileId', 'memories.get'), {
      name: 'Get assistant memory',
      description:
        'Get a personal memory file the assistant keeps for you, including its content.',
      agentAccess: 'deny'
    })
    .use(readMemories)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantScopedFilePresenter)
    .do(async ctx => {
      let { scopedFile, content } = await productAssistantScopedFileService.getContentForActor(
        {
          actor: getAssistantScope(ctx).actor,
          scopedFileId: requireParam(ctx.params, 'assistantScopedFileId')
        }
      );

      return assistantScopedFilePresenter.present({ scopedFile, content });
    }),

  deleteAssistantMemory: assistantInstanceGroup
    .delete(instancePath('memories/:assistantScopedFileId', 'memories.delete'), {
      name: 'Delete assistant memory',
      description: 'Delete a personal memory file the assistant keeps for you.',
      agentAccess: 'deny'
    })
    .use(writeMemories)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantScopedFilePresenter)
    .do(async ctx => {
      let scopedFile = await productAssistantScopedFileService.deleteForActor({
        actor: getAssistantScope(ctx).actor,
        auditScope: ctx.auditScope,
        scopedFileId: requireParam(ctx.params, 'assistantScopedFileId')
      });

      return assistantScopedFilePresenter.present({ scopedFile });
    })
};
