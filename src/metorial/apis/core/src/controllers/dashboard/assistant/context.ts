import { forbiddenError, ServiceError } from '@lowerdeck/error';
import type { Instance, Project, ResourceActor } from '@metorial/db';
import {
  productAssistantConversationService,
  productAssistantMessageService,
  productAssistantService,
  type AssistantAccess
} from '@metorial/module-product-assistant';
import {
  getInstanceCargoAccess,
  type InstanceCargoAccessContext
} from '../../../lib/cargoAccess';
import { getActorScope, type ActorScopeContext } from '../../../lib/actorScope';
import { requireParam } from '../../../lib/requireParam';
import { hasFlags } from '../../../middleware/hasFlags';
import { instanceGroup } from '../../../middleware/instanceGroup';

let assistantActorMessages = {
  owner: 'Assistant conversations can only be accessed by their owner',
  context: 'Assistant actor context is required',
  endpoints: 'assistant endpoints'
};

export let getAssistantScope = (ctx: ActorScopeContext) =>
  getActorScope(ctx, assistantActorMessages);

export let getAssistantAccess = async (
  ctx: InstanceCargoAccessContext
): Promise<AssistantAccess> => {
  let access = await getInstanceCargoAccess(ctx);

  return {
    authorization: access.authorization,
    auditScope: access.auditScope,
    accessTags: access.accessTags,
    defaultPermissions: access.defaultPermissions,
    overridePermissions: access.overridePermissions
  };
};

export let assistantInstanceGroup = instanceGroup.use(hasFlags(['ai-available']));

export let assistantGroup = assistantInstanceGroup.use(async ctx => {
  let assistant = await productAssistantService.get({
    project: ctx.project,
    assistantId: requireParam(ctx.params, 'assistantId')
  });

  return { assistant };
});

export let assistantConversationGroup = assistantInstanceGroup.use(async ctx => {
  let assistantConversationId = requireParam(ctx.params, 'assistantConversationId');

  let assistantConversation =
    await productAssistantConversationService.getAssistantConversationById({
      ...getAssistantScope(ctx),
      conversationId: assistantConversationId
    });

  return { assistantConversation };
});

let assertDashboardWritable = (conversation: { origin: string }) => {
  if (conversation.origin == 'slack') {
    throw new ServiceError(
      forbiddenError({
        message: 'This conversation is read-only in the dashboard',
        description: 'Conversations started in Slack can only be continued in Slack.'
      })
    );
  }
};

export let assistantWritableConversationGroup = assistantConversationGroup.use(async ctx => {
  assertDashboardWritable(ctx.assistantConversation);
  return {};
});

let loadAssistantMessage = async (ctx: {
  params: Record<string, string | undefined>;
  project: Project;
  instance: Instance;
  resourceActor?: ResourceActor;
  consumerProfileFromHeader?: boolean;
  assistantConversation: Parameters<
    typeof productAssistantMessageService.getAssistantMessageById
  >[0]['conversation'];
}) => {
  let assistantMessageId = requireParam(ctx.params, 'assistantMessageId');

  let assistantConversationItem = await productAssistantMessageService.getAssistantMessageById(
    {
      ...getAssistantScope(ctx),
      conversation: ctx.assistantConversation,
      messageId: assistantMessageId
    }
  );

  return { assistantConversationItem };
};

export let assistantMessageGroup = assistantConversationGroup.use(loadAssistantMessage);

export let assistantWritableMessageGroup =
  assistantWritableConversationGroup.use(loadAssistantMessage);
