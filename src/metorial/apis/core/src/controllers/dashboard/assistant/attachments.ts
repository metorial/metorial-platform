import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { productAssistantConversationAttachmentService } from '@metorial/module-product-assistant';
import { assistantConversationAttachmentPresenter } from '@metorial/presenters';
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

export let assistantAttachmentHandlers = {
  listAssistantConversationAttachments: assistantConversationGroup
    .get(
      instancePath(
        'conversations/:assistantConversationId/attachments',
        'conversations.attachments.list'
      ),
      {
        name: 'List assistant conversation attachments',
        description: 'List the files attached to an assistant conversation.',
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
    .outputList(assistantConversationAttachmentPresenter)
    .do(async ctx => {
      let paginator = await productAssistantConversationAttachmentService.list({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, conversationAttachment =>
        assistantConversationAttachmentPresenter.present({ conversationAttachment })
      );
    }),

  createAssistantConversationAttachment: assistantWritableConversationGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/attachments',
        'conversations.attachments.create'
      ),
      {
        name: 'Create assistant conversation attachment',
        description:
          'Attach an uploaded file to an assistant conversation. Upload the file with the assistant_attachment purpose first, then add the attachment to a message with an attachment part.',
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
        file_id: v.string({
          description: 'The id of a file you uploaded with the assistant_attachment purpose'
        })
      })
    )
    .output(assistantConversationAttachmentPresenter)
    .do(async ctx => {
      let conversationAttachment = await productAssistantConversationAttachmentService.create({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        access: await getAssistantAccess(ctx),
        auditScope: ctx.auditScope,
        fileId: ctx.body.file_id
      });

      return assistantConversationAttachmentPresenter.present({ conversationAttachment });
    }),

  getAssistantConversationAttachment: assistantConversationGroup
    .get(
      instancePath(
        'conversations/:assistantConversationId/attachments/:assistantConversationAttachmentId',
        'conversations.attachments.get'
      ),
      {
        name: 'Get assistant conversation attachment',
        description: 'Get an attachment of an assistant conversation, including its content.',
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
    .output(assistantConversationAttachmentPresenter)
    .do(async ctx => {
      let { attachment, content } =
        await productAssistantConversationAttachmentService.getWithContent({
          ...getAssistantScope(ctx),
          conversation: ctx.assistantConversation,
          attachmentId: requireParam(ctx.params, 'assistantConversationAttachmentId')
        });

      return assistantConversationAttachmentPresenter.present({
        conversationAttachment: attachment,
        content
      });
    }),

  deleteAssistantConversationAttachment: assistantWritableConversationGroup
    .delete(
      instancePath(
        'conversations/:assistantConversationId/attachments/:assistantConversationAttachmentId',
        'conversations.attachments.delete'
      ),
      {
        name: 'Delete assistant conversation attachment',
        description: 'Remove an attachment from an assistant conversation.',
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
    .output(assistantConversationAttachmentPresenter)
    .do(async ctx => {
      let conversationAttachment = await productAssistantConversationAttachmentService.delete({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        auditScope: ctx.auditScope,
        attachmentId: requireParam(ctx.params, 'assistantConversationAttachmentId')
      });

      return assistantConversationAttachmentPresenter.present({ conversationAttachment });
    })
};
