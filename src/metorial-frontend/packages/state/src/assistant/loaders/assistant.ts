import type {
  State as AssistantRunState,
  StateItem as AssistantRunStateItem
} from '@metorial/product-assistant-client';
import type {
  DashboardInstanceAssistantsGetOutput,
  DashboardInstanceAssistantsListQuery,
  DashboardInstanceAssistantsPreferencesGetOutput,
  DashboardInstanceAssistantsPreferencesUpdateBody,
  DashboardInstanceConversationsCreateBody,
  DashboardInstanceConversationsGetOutput,
  DashboardInstanceConversationsListQuery,
  DashboardInstanceConversationsUpdateBody,
  DashboardInstanceConversationsMessagesApprovalsBody,
  DashboardInstanceConversationsMessagesCreateBody,
  DashboardInstanceConversationsMessagesFeedbackSetBody,
  DashboardInstanceConversationsMessagesGetOutput,
  DashboardInstanceConversationsMessagesListQuery,
  DashboardInstanceConversationsMessagesQuestionAnswersBody,
  DashboardInstanceConversationsMessagesRegenerateBody,
  DashboardInstanceConversationsQueueCreateBody,
  DashboardInstanceConversationsQueueListOutput,
  DashboardInstanceConversationsQueueUpdateBody
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { useEffect } from 'react';
import { autoPaginate } from '../../lib/autoPaginate';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';
import { assistantProjectLoader, assistantProjectsLoader } from './projects';

export type Assistant = DashboardInstanceAssistantsGetOutput;
export type AssistantConversation = DashboardInstanceConversationsGetOutput;
export type AssistantConversationMessage = DashboardInstanceConversationsMessagesGetOutput;
export type AssistantLiveState = AssistantRunState;
export type AssistantLiveStateItem = AssistantRunStateItem;
export type AssistantPreference = DashboardInstanceAssistantsPreferencesGetOutput;
export type AssistantWriteApproval = AssistantPreference['writeApproval'];
export type AssistantQueuedMessage =
  DashboardInstanceConversationsQueueListOutput['items'][number];
export type AssistantMessageFeedback = NonNullable<AssistantConversationMessage['myFeedback']>;
export type AssistantFeedbackReason = AssistantMessageFeedback['reasons'][number];
export type AssistantQuestionAnswers =
  DashboardInstanceConversationsMessagesQuestionAnswersBody['answers'];

export let metorialAssistantSlug = 'dashboard';
export let defaultAssistantSlug = metorialAssistantSlug;

type AssistantScope = {
  organizationId: string;
  instanceId: string;
};

type ConversationScope = AssistantScope & {
  assistantConversationId: string;
};

type MessageScope = ConversationScope & {
  assistantMessageId: string;
};

type PollingOptions = {
  pollingIntervalMs?: number | null;
};

let usePollingRefetch = (
  refetch: (() => void) | undefined,
  pollingIntervalMs?: number | null,
  enabled: boolean = true
) => {
  useEffect(() => {
    if (!enabled || !refetch || !pollingIntervalMs || pollingIntervalMs <= 0) return;

    let interval = setInterval(() => {
      refetch();
    }, pollingIntervalMs);

    return () => clearInterval(interval);
  }, [enabled, pollingIntervalMs, refetch]);
};

export let assistantsLoader = createLoader({
  name: 'assistants',
  parents: [],
  fetch: (i: AssistantScope & DashboardInstanceAssistantsListQuery) =>
    withAuth(sdk => sdk.assistant.assistants.list(i.instanceId, i)),
  mutators: {}
});

export let useAssistants = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  query?: DashboardInstanceAssistantsListQuery | null
) => {
  return usePaginator(
    pagination =>
      assistantsLoader.use(
        organizationId && instanceId && query !== null
          ? {
              organizationId,
              instanceId,
              ...pagination,
              ...(query ?? {})
            }
          : null
      ),
    organizationId && instanceId ? `${organizationId}:${instanceId}` : null
  );
};

export let assistantLoader = createLoader({
  name: 'assistant',
  parents: [assistantsLoader],
  fetch: (i: AssistantScope & { assistantId: string }) =>
    withAuth(sdk => sdk.assistant.assistants.get(i.instanceId, i.assistantId)),
  mutators: {}
});

export let useAssistant = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantId: string | null | undefined
) => {
  return assistantLoader.use(
    organizationId && instanceId && assistantId
      ? {
          organizationId,
          instanceId,
          assistantId
        }
      : null
  );
};

export let useFixedAssistant = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantSlug?: string | null
) => {
  return useAssistant(organizationId, instanceId, assistantSlug ?? defaultAssistantSlug);
};

export let assistantPreferenceLoader = createLoader({
  name: 'assistantPreference',
  parents: [],
  fetch: (i: AssistantScope & { assistantId: string }) =>
    withAuth(sdk => sdk.assistant.assistants.preferences.get(i.instanceId, i.assistantId)),
  mutators: {
    update: async (
      i: DashboardInstanceAssistantsPreferencesUpdateBody,
      { input: { instanceId, assistantId }, setOutput }
    ) => {
      let preference = await withAuth(sdk =>
        sdk.assistant.assistants.preferences.update(instanceId, assistantId, i)
      );

      setOutput(preference);

      return preference;
    }
  }
});

export let useAssistantPreference = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantId: string | null | undefined
) => {
  let preference = assistantPreferenceLoader.use(
    organizationId && instanceId && assistantId
      ? {
          organizationId,
          instanceId,
          assistantId
        }
      : null
  );

  return {
    ...preference,
    useUpdateMutator: preference.useMutator('update')
  };
};

export let conversationsLoader = createLoader({
  name: 'assistantConversations',
  parents: [assistantProjectsLoader, assistantProjectLoader],
  fetch: (i: AssistantScope & DashboardInstanceConversationsListQuery) =>
    withAuth(sdk => sdk.assistant.conversations.list(i.instanceId, i)),
  mutators: {}
});

export let useConversations = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  query?: DashboardInstanceConversationsListQuery | null
) => {
  return usePaginator(
    pagination =>
      conversationsLoader.use(
        organizationId && instanceId && query !== null
          ? {
              organizationId,
              instanceId,
              ...pagination,
              ...(query ?? {})
            }
          : null
      ),
    organizationId && instanceId
      ? `${organizationId}:${instanceId}:${query?.assistantProjectId ?? 'all'}`
      : null
  );
};

export let useCreateConversation = conversationsLoader.createExternalMutator(
  (i: DashboardInstanceConversationsCreateBody & AssistantScope) =>
    withAuth(sdk => sdk.assistant.conversations.create(i.instanceId, i)),
  {
    disableToast: true
  }
);

export let conversationLoader = createLoader({
  name: 'assistantConversation',
  parents: [conversationsLoader, assistantProjectsLoader, assistantProjectLoader],
  fetch: (i: ConversationScope) =>
    withAuth(sdk => sdk.assistant.conversations.get(i.instanceId, i.assistantConversationId)),
  mutators: {
    update: (i: DashboardInstanceConversationsUpdateBody, { output: { id, instanceId } }) =>
      withAuth(sdk => sdk.assistant.conversations.update(instanceId, id, i))
  }
});

export let useConversation = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined
) => {
  let conversation = conversationLoader.use(
    organizationId && instanceId && assistantConversationId
      ? {
          organizationId,
          instanceId,
          assistantConversationId
        }
      : null
  );

  return {
    ...conversation,
    updateMutator: conversation.useMutator('update')
  };
};

export let conversationMessagesLoader = createLoader({
  name: 'assistantConversationMessages',
  parents: [conversationLoader],
  fetch: (i: ConversationScope & DashboardInstanceConversationsMessagesListQuery) =>
    withAuth(sdk =>
      sdk.assistant.conversations.messages.list(i.instanceId, i.assistantConversationId, i)
    ),
  mutators: {}
});

export let useConversationMessages = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined,
  query?: DashboardInstanceConversationsMessagesListQuery | null
) => {
  return usePaginator(
    pagination =>
      conversationMessagesLoader.use(
        organizationId && instanceId && assistantConversationId && query !== null
          ? {
              organizationId,
              instanceId,
              assistantConversationId,
              ...pagination,
              ...(query ?? {})
            }
          : null
      ),
    organizationId && instanceId && assistantConversationId
      ? `${organizationId}:${instanceId}:${assistantConversationId}`
      : null
  );
};

export let conversationMessageLoader = createLoader({
  name: 'assistantConversationMessage',
  parents: [conversationMessagesLoader],
  fetch: (i: ConversationScope & { assistantMessageId: string }) =>
    withAuth(sdk =>
      sdk.assistant.conversations.messages.get(
        i.instanceId,
        i.assistantConversationId,
        i.assistantMessageId
      )
    ),
  mutators: {}
});

export let useConversationMessage = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined,
  assistantMessageId: string | null | undefined
) => {
  return conversationMessageLoader.use(
    organizationId && instanceId && assistantConversationId && assistantMessageId
      ? {
          organizationId,
          instanceId,
          assistantConversationId,
          assistantMessageId
        }
      : null
  );
};

export let useCreateConversationMessage = conversationMessagesLoader.createExternalMutator(
  (i: DashboardInstanceConversationsMessagesCreateBody & ConversationScope) =>
    withAuth(sdk =>
      sdk.assistant.conversations.messages.create(i.instanceId, i.assistantConversationId, i)
    ),
  {
    disableToast: true
  }
);

export let useRespondToConversationApprovals =
  conversationMessagesLoader.createExternalMutator(
    (
      i: DashboardInstanceConversationsMessagesApprovalsBody &
        ConversationScope & { assistantMessageId: string }
    ) =>
      withAuth(sdk =>
        sdk.assistant.conversations.messages.approvals(
          i.instanceId,
          i.assistantConversationId,
          i.assistantMessageId,
          { responses: i.responses, remember: i.remember }
        )
      ),
    {
      disableToast: true
    }
  );

export let useCancelConversationMessage = conversationMessagesLoader.createExternalMutator(
  (i: ConversationScope & { assistantMessageId: string }) =>
    withAuth(sdk =>
      sdk.assistant.conversations.messages.cancel(
        i.instanceId,
        i.assistantConversationId,
        i.assistantMessageId
      )
    ),
  {
    disableToast: true
  }
);

export let allConversationMessagesLoader = createLoader({
  name: 'allAssistantConversationMessages',
  parents: [conversationLoader, conversationMessagesLoader],
  fetch: (
    i: ConversationScope &
      Omit<DashboardInstanceConversationsMessagesListQuery, 'after' | 'before' | 'cursor'>
  ) =>
    withAuth(sdk =>
      autoPaginate(cursor =>
        sdk.assistant.conversations.messages.list(i.instanceId, i.assistantConversationId, {
          ...i,
          ...cursor,
          limit: i.limit ?? 100,
          order: i.order ?? 'asc'
        })
      )
    ),
  mutators: {}
});

export let useAllConversationMessages = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined,
  query?: Omit<
    DashboardInstanceConversationsMessagesListQuery,
    'after' | 'before' | 'cursor'
  > &
    PollingOptions
) => {
  let { pollingIntervalMs, ...messageQuery } = query ?? {};

  let data = allConversationMessagesLoader.use(
    organizationId && instanceId && assistantConversationId
      ? {
          organizationId,
          instanceId,
          assistantConversationId,
          ...messageQuery
        }
      : null
  );

  usePollingRefetch(
    data.refetch,
    pollingIntervalMs,
    !!organizationId && !!instanceId && !!assistantConversationId
  );

  return data;
};

export let conversationQueueLoader = createLoader({
  name: 'assistantConversationQueue',
  parents: [allConversationMessagesLoader],
  fetch: (i: ConversationScope) =>
    withAuth(sdk =>
      sdk.assistant.conversations.queue.list(i.instanceId, i.assistantConversationId)
    ),
  mutators: {
    create: (body: DashboardInstanceConversationsQueueCreateBody, { input }) =>
      withAuth(sdk =>
        sdk.assistant.conversations.queue.create(
          input.instanceId,
          input.assistantConversationId,
          body
        )
      ),
    update: (
      i: DashboardInstanceConversationsQueueUpdateBody & { queuedMessageId: string },
      { input }
    ) => {
      let { queuedMessageId, ...body } = i;

      return withAuth(sdk =>
        sdk.assistant.conversations.queue.update(
          input.instanceId,
          input.assistantConversationId,
          queuedMessageId,
          body
        )
      );
    },
    delete: (i: { queuedMessageId: string }, { input }) =>
      withAuth(sdk =>
        sdk.assistant.conversations.queue.delete(
          input.instanceId,
          input.assistantConversationId,
          i.queuedMessageId
        )
      ),
    sendNow: (i: { queuedMessageId: string }, { input }) =>
      withAuth(sdk =>
        sdk.assistant.conversations.queue.sendNow(
          input.instanceId,
          input.assistantConversationId,
          i.queuedMessageId
        )
      )
  }
});

export let useConversationQueue = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined
) => {
  let data = conversationQueueLoader.use(
    organizationId && instanceId && assistantConversationId
      ? {
          organizationId,
          instanceId,
          assistantConversationId
        }
      : null
  );

  return {
    ...data,
    useCreateMutator: data.useMutator('create'),
    useUpdateMutator: data.useMutator('update'),
    useDeleteMutator: data.useMutator('delete'),
    useSendNowMutator: data.useMutator('sendNow')
  };
};

export let useAnswerAssistantQuestions = allConversationMessagesLoader.createExternalMutator(
  (i: MessageScope & DashboardInstanceConversationsMessagesQuestionAnswersBody) =>
    withAuth(sdk =>
      sdk.assistant.conversations.messages.questionAnswers(
        i.instanceId,
        i.assistantConversationId,
        i.assistantMessageId,
        { toolCallId: i.toolCallId, answers: i.answers }
      )
    )
);

export let useCancelAssistantMessage = allConversationMessagesLoader.createExternalMutator(
  (i: MessageScope) =>
    withAuth(sdk =>
      sdk.assistant.conversations.messages.cancel(
        i.instanceId,
        i.assistantConversationId,
        i.assistantMessageId
      )
    )
);

export let useRegenerateAssistantMessage = allConversationMessagesLoader.createExternalMutator(
  (i: MessageScope & DashboardInstanceConversationsMessagesRegenerateBody) =>
    withAuth(sdk =>
      sdk.assistant.conversations.messages.regenerate(
        i.instanceId,
        i.assistantConversationId,
        i.assistantMessageId,
        { modelId: i.modelId }
      )
    )
);

export let useSetAssistantMessageFeedback =
  allConversationMessagesLoader.createExternalMutator(
    (i: MessageScope & DashboardInstanceConversationsMessagesFeedbackSetBody) =>
      withAuth(sdk =>
        sdk.assistant.conversations.messages.feedback.set(
          i.instanceId,
          i.assistantConversationId,
          i.assistantMessageId,
          { rating: i.rating, reasons: i.reasons, comment: i.comment }
        )
      )
  );

export let useDeleteAssistantMessageFeedback =
  allConversationMessagesLoader.createExternalMutator((i: MessageScope) =>
    withAuth(sdk =>
      sdk.assistant.conversations.messages.feedback.delete(
        i.instanceId,
        i.assistantConversationId,
        i.assistantMessageId
      )
    )
  );
