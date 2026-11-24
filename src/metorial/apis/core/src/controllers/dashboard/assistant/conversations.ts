import { badRequestError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { productAssistantConversationService } from '@metorial/module-product-assistant';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import { assistantConversationPresenter } from '@metorial/presenters';
import {
  assistantConversationGroup,
  assistantInstanceGroup,
  assistantWritableConversationGroup,
  getAssistantAccess,
  getAssistantScope
} from './context';

let splitConversationInput = (input: Record<string, unknown> | undefined) => {
  if (!input) return { skillIds: [], assistantInput: input };

  let { skill_ids: skillIds, ...rest } = input;
  if (skillIds === undefined) return { skillIds: [], assistantInput: input };

  if (!Array.isArray(skillIds) || skillIds.some(skillId => typeof skillId != 'string')) {
    throw new ServiceError(
      badRequestError({ message: 'input.skill_ids must be an array of skill ids' })
    );
  }

  return {
    skillIds: skillIds as string[],
    assistantInput: Object.keys(rest).length ? rest : undefined
  };
};

export let assistantConversationHandlers = {
  listConversations: assistantInstanceGroup
    .get(instancePath('conversations', 'conversations.list'), {
      name: 'List assistant conversations',
      description: 'List assistant conversations in an instance.'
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
          assistant_id: v.optional(v.union([v.string(), v.array(v.string())])),
          assistant_project_id: v.optional(
            v.string({ description: 'Only return conversations in this project' })
          ),
          origin: v.optional(
            v.union([
              v.enumOf(['dashboard', 'slack']),
              v.array(v.enumOf(['dashboard', 'slack']))
            ]),
            { description: 'Where the conversations were started. Defaults to dashboard.' }
          )
        })
      )
    )
    .outputList(assistantConversationPresenter)
    .do(async ctx => {
      let assistantIds = normalizeArrayParam(ctx.query.assistant_id);
      let paginator = await productAssistantConversationService.listAssistantConversations({
        ...getAssistantScope(ctx),
        assistantIds,
        assistantProjectId: ctx.query.assistant_project_id,
        origins: normalizeArrayParam(ctx.query.origin)
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, assistantConversation =>
        assistantConversationPresenter.present({
          assistantConversation,
          organization: ctx.organization,
          instance: ctx.instance
        })
      );
    }),

  createConversation: assistantInstanceGroup
    .post(instancePath('conversations', 'conversations.create'), {
      name: 'Create assistant conversation',
      description: 'Create a new assistant conversation in an instance.'
    })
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
        assistant_id: v.string(),
        title: v.optional(v.string()),
        assistant_project_id: v.optional(
          v.string({ description: 'The id of a project to create the conversation in' })
        ),
        input: v.optional(v.record(v.any()))
      })
    )
    .output(assistantConversationPresenter)
    .do(async ctx => {
      let { skillIds, assistantInput } = splitConversationInput(ctx.body.input);

      let assistantConversation =
        await productAssistantConversationService.createAssistantConversation({
          ...getAssistantScope(ctx),
          access: await getAssistantAccess(ctx),
          auditScope: ctx.auditScope,
          skillIds,
          input: {
            assistantId: ctx.body.assistant_id,
            title: ctx.body.title,
            assistantProjectId: ctx.body.assistant_project_id,
            input: assistantInput
          }
        });

      return assistantConversationPresenter.present({
        assistantConversation,
        organization: ctx.organization,
        instance: ctx.instance
      });
    }),

  getConversation: assistantConversationGroup
    .get(instancePath('conversations/:assistantConversationId', 'conversations.get'), {
      name: 'Get assistant conversation',
      description: 'Get a specific assistant conversation.'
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
    .output(assistantConversationPresenter)
    .do(async ctx => {
      return assistantConversationPresenter.present({
        assistantConversation: ctx.assistantConversation,
        organization: ctx.organization,
        instance: ctx.instance
      });
    }),

  updateConversation: assistantWritableConversationGroup
    .patch(instancePath('conversations/:assistantConversationId', 'conversations.update'), {
      name: 'Update assistant conversation',
      description: 'Update a specific assistant conversation.'
    })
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
        title: v.optional(v.string()),
        assistant_project_id: v.optional(
          v.nullable(
            v.string({
              description:
                'The id of the project to move the conversation into. Send null to remove it from its project'
            })
          )
        )
      })
    )
    .output(assistantConversationPresenter)
    .do(async ctx => {
      let assistantConversation =
        await productAssistantConversationService.updateAssistantConversation({
          ...getAssistantScope(ctx),
          conversation: ctx.assistantConversation,
          input: {
            title: ctx.body.title,
            assistantProjectId: ctx.body.assistant_project_id
          }
        });

      return assistantConversationPresenter.present({
        assistantConversation,
        organization: ctx.organization,
        instance: ctx.instance
      });
    })
};
