import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import {
  conversationsLoader,
  metorialAssistantSlug,
  useAnswerAssistantQuestions,
  useAssistantConversationSkills,
  useAssistantPreference,
  useAttachAssistantSkill,
  useCancelAssistantMessage,
  useConversationHistory,
  useCurrentInstance,
  useCurrentOrganization,
  useDetachAssistantSkill,
  useMetorialAssistantEnabled,
  useRegenerateAssistantMessage,
  type AssistantConversationMessage,
  type AssistantQueuedMessage,
  type AssistantQuestionAnswers
} from '@metorial/state';
import { theme, Tooltip } from '@metorial/ui';
import { RiFolderLine } from '@remixicon/react';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import {
  AssistantAttachmentContext,
  AssistantFilesPanel,
  AssistantHero,
  ConversationProjectCrumb,
  getConversationProjectMenuItems,
  getMessageAttachments,
  pendingApprovals,
  AssistantTranscript,
  buildTurns,
  ConversationHeader,
  Dock,
  ErrorCallout,
  getAgentShortName,
  latestTodos,
  pendingQuestion,
  queuedMessageText,
  ScrollArea,
  Stage,
  useAgentPreferences,
  useDensity,
  Column,
  type AgentOrbState,
  type AssistantConversationNavigationState,
  type ApprovalDecision,
  type AssistantModelOption,
  type AssistantPermissionControl,
  type AssistantSuggestion,
  type PendingApproval,
  type PickedSkill,
  type SkillChipItem,
  type ComposerMode,
  type StateItemOf,
  type TranscriptContextValue,
  type Turn
} from '../components';
import type { ApprovalRemember } from '../components/dock/approval';
import { IconButton } from '../components/primitives';
import { getAssistantPageContext } from '../lib/pageContext';
import type { AssistantProjectNavigation } from '../lib/projectNavigation';
import { useAttachmentUploads } from '../lib/useAttachmentUploads';

type SubmittedAttachment = NonNullable<
  NonNullable<AssistantConversationNavigationState>['initialAttachments']
>[number];

let noAttachments: SubmittedAttachment[] = [];

let ReadOnlyNotice = styled.div`
  flex: none;
  padding: 14px 16px 18px;
  border-top: 1px solid ${theme.colors.gray300};
  color: ${theme.colors.gray600};
  font-size: 13px;
  text-align: center;
`;

let TranscriptEnd = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 0 24px;
`;

let HeroColumn = styled(Column)`
  min-height: 100%;
  display: flex;
  flex-direction: column;
`;

let defaultSuggestions: AssistantSuggestion[] = [
  {
    id: 'summarize',
    label: 'Summarize the instance',
    prompt: 'Summarize the current state of this instance and the most important next steps.'
  },
  {
    id: 'investigate',
    label: 'Investigate an error',
    prompt: 'Investigate the likely root cause of the issue I am looking at.'
  },
  {
    id: 'review',
    label: 'Review recent changes',
    prompt: 'Review the relevant files and explain the most important changes.'
  }
];

let defaultCapabilities = { todos: true, questions: true };

let getComposerParentMessageId = (d: {
  referenceMessage: AssistantConversationMessage | null | undefined;
  rootMessageId: string | null | undefined;
}) => {
  if (!d.referenceMessage) return d.rootMessageId ?? null;
  if (d.referenceMessage.type == 'assistant' || d.referenceMessage.type == 'root') {
    return d.referenceMessage.id;
  }

  return null;
};

type AssistantConversationSceneProps = {
  enabled?: boolean;
  assistantConversationId?: string;
  initialPrompt?: string;
  initialModelId?: string;
  onInitialPromptConsumed?: () => void;
  layout?: 'page' | 'embedded';
  suggestions?: AssistantSuggestion[];
  setRestrictHeight?: (enabled: boolean) => void;
  onOpenConversation?: (conversationId: string) => void;
  onOpenHistory?: () => void;
  onNewConversation?: () => void;
  projectNavigation?: AssistantProjectNavigation;
};

let AssistantConversationSceneInner = (p: AssistantConversationSceneProps) => {
  let navigate = useNavigate();
  let location = useLocation();
  let { assistantConversationId: routeAssistantConversationId } = useParams();
  let assistantConversationId = p.assistantConversationId ?? routeAssistantConversationId;
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let history = useConversationHistory(
    organization.data?.id,
    instance.data?.id,
    assistantConversationId,
    { pollingIntervalMs: 3000 }
  );
  let preferences = useAgentPreferences();

  let createQueued = history.queue.useCreateMutator();
  let deleteQueued = history.queue.useDeleteMutator();
  let sendQueuedNow = history.queue.useSendNowMutator();
  let cancelMessage = useCancelAssistantMessage();
  let answerQuestions = useAnswerAssistantQuestions();
  let regenerateMessage = useRegenerateAssistantMessage();

  let [draft, setDraft] = useState('');
  let [selectedModelId, setSelectedModelId] = useState<string>();
  let [isSubmitting, setIsSubmitting] = useState(false);
  let [isFilesOpen, setIsFilesOpen] = useState(false);

  let stageRef = useRef<HTMLDivElement | null>(null);
  let scrollRef = useRef<HTMLDivElement | null>(null);
  let composerRef = useRef<HTMLTextAreaElement | null>(null);
  let stickRef = useRef(true);
  let didConsumeInitialPromptRef = useRef(false);
  let lastLiveRequestIdRef = useRef<string | null>(null);
  let observedTitleRef = useRef<{ conversationId: string; title: string | null } | null>(null);

  let density = useDensity(stageRef);

  if (history.activeRequestId) lastLiveRequestIdRef.current = history.activeRequestId;

  let locationState = location.state as AssistantConversationNavigationState;
  let initialPrompt =
    typeof p.initialPrompt == 'string'
      ? p.initialPrompt.trim()
      : typeof locationState?.initialPrompt == 'string'
        ? locationState.initialPrompt.trim()
        : '';
  let initialAttachments = locationState?.initialAttachments ?? noAttachments;
  let initialModelId =
    typeof p.initialModelId == 'string'
      ? p.initialModelId
      : typeof locationState?.initialModelId == 'string'
        ? locationState.initialModelId
        : undefined;

  let assistant = history.conversation.data?.assistant;
  let isDashboardAgent = assistant?.slug == metorialAssistantSlug;
  let getMessageContext = () => (isDashboardAgent ? getAssistantPageContext() : undefined);
  let agentName = assistant?.name ?? 'Assistant';
  let agent = useMemo(
    () => ({
      name: agentName,
      shortName: getAgentShortName(agentName),
      slug: assistant?.slug ?? ''
    }),
    [agentName, assistant?.slug]
  );
  let capabilities = useMemo(
    () =>
      assistant?.capabilities
        ? {
            todos: assistant.capabilities.todos,
            questions: assistant.capabilities.questions
          }
        : defaultCapabilities,
    [assistant?.capabilities]
  );

  let modelOptions = useMemo<AssistantModelOption[]>(
    () =>
      assistant?.availableModels.map(model => ({
        id: model.id,
        label: model.name,
        description: model.provider.name
      })) ?? [],
    [assistant?.availableModels]
  );

  let composerParentMessageId = getComposerParentMessageId({
    referenceMessage: history.referenceMessage,
    rootMessageId: history.conversation.data?.rootMessageId
  });
  let conversationTitle = history.conversation.data?.title?.trim() || null;

  let turns = useMemo(
    () =>
      buildTurns({
        messages: history.currentMessages,
        liveItems: history.liveItems,
        activeRequestId: history.activeRequestId,
        liveRequestId: lastLiveRequestIdRef.current
      }),
    [history.currentMessages, history.liveItems, history.activeRequestId]
  );

  let lastTurn = turns[turns.length - 1] ?? null;
  let question =
    capabilities.questions && lastTurn?.status == 'waiting'
      ? pendingQuestion(lastTurn.items)
      : null;
  let todos = capabilities.todos && lastTurn ? latestTodos(lastTurn.items) : null;
  let approvals = useMemo(
    () => (lastTurn?.status == 'waiting' ? pendingApprovals(lastTurn.items) : []),
    [lastTurn]
  );
  let queue = history.queue.data?.items ?? [];

  let running = !!history.activeRequestId || history.isCreatingMessage;
  let asking = (!!question || approvals.length > 0) && !running;
  let isBusy = running || asking || isSubmitting;

  let orbState: AgentOrbState = running ? 'working' : asking ? 'listening' : 'idle';
  let composerMode: ComposerMode = asking
    ? 'asking'
    : running
      ? 'running'
      : turns.length
        ? 'idle'
        : 'empty';

  let scope = useMemo(
    () =>
      organization.data && instance.data && assistantConversationId
        ? {
            organizationId: organization.data.id,
            instanceId: instance.data.id,
            assistantConversationId
          }
        : null,
    [organization.data?.id, instance.data?.id, assistantConversationId]
  );

  let uploads = useAttachmentUploads({
    conversationId: isDashboardAgent ? assistantConversationId : null
  });
  let attachmentScope = useMemo(
    () => (assistantConversationId ? { conversationId: assistantConversationId } : null),
    [assistantConversationId]
  );

  let conversationSkills = useAssistantConversationSkills(
    organization.data?.id,
    instance.data?.id,
    isDashboardAgent ? assistantConversationId : null
  );
  let attachSkill = useAttachAssistantSkill();
  let detachSkill = useDetachAssistantSkill();
  let skillChips = useMemo<SkillChipItem[]>(
    () =>
      (conversationSkills.data?.items ?? []).map(skill => ({
        skillId: skill.skillId,
        name: skill.name,
        available: skill.available
      })),
    [conversationSkills.data]
  );

  let preference = useAssistantPreference(
    organization.data?.id,
    instance.data?.id,
    isDashboardAgent ? assistant?.id : null
  );
  let updatePreference = preference.useUpdateMutator();
  let hasConversationGrant = history.conversation.data?.writeApprovalGrant == 'allow_all';
  let permission: AssistantPermissionControl | undefined =
    isDashboardAgent && preference.data
      ? {
          value:
            hasConversationGrant || preference.data.writeApproval == 'allow_all'
              ? 'allow_all'
              : 'ask',
          disabled: preference.isLoading || updatePreference.isLoading || hasConversationGrant,
          hint: hasConversationGrant
            ? 'All writes are allowed in this conversation.'
            : 'Choose whether the agent asks before making changes.',
          onChange: hasConversationGrant
            ? undefined
            : writeApproval => void updatePreference.mutate({ writeApproval })
        }
      : undefined;

  useEffect(() => {
    if (!assistantConversationId || !history.conversation.data) return;

    let previous = observedTitleRef.current;
    observedTitleRef.current = {
      conversationId: assistantConversationId,
      title: conversationTitle
    };

    if (!previous || previous.conversationId != assistantConversationId) return;
    if (previous.title || !conversationTitle) return;

    conversationsLoader.refetchAll();
  }, [assistantConversationId, conversationTitle, history.conversation.data]);

  useEffect(() => {
    p.setRestrictHeight?.(true);
    return () => p.setRestrictHeight?.(false);
  }, [p.setRestrictHeight]);

  useEffect(() => {
    let defaultModelId = assistant?.defaultModel?.id;
    if (defaultModelId) setSelectedModelId(current => current ?? defaultModelId);
  }, [assistant?.defaultModel?.id]);

  useEffect(() => {
    if (initialModelId) setSelectedModelId(current => current ?? initialModelId);
  }, [initialModelId]);

  useEffect(() => {
    if (!initialPrompt && !initialAttachments.length) return;
    if (didConsumeInitialPromptRef.current) return;
    if (!scope || !composerParentMessageId) return;

    didConsumeInitialPromptRef.current = true;
    if (p.onInitialPromptConsumed) p.onInitialPromptConsumed();
    else navigate(location.pathname, { replace: true, state: null });

    stickRef.current = true;
    void history
      .submitMessage({
        text: initialPrompt,
        attachments: initialAttachments,
        parentMessageId: composerParentMessageId,
        modelId: initialModelId ?? selectedModelId,
        context: getMessageContext()
      })
      .catch(() => setDraft(current => current || initialPrompt));
  }, [composerParentMessageId, initialPrompt, scope]);

  useLayoutEffect(() => {
    let element = scrollRef.current;
    if (!element || !stickRef.current) return;
    element.scrollTop = element.scrollHeight;
  }, [
    turns,
    history.liveSnapshotIndex,
    queue.length,
    question?.id,
    approvals.length,
    todos?.length
  ]);

  let sendText = async (text: string, withAttachments = true) => {
    let trimmed = text.trim();
    let attachments = withAttachments && isDashboardAgent ? uploads.registered : noAttachments;
    if ((!trimmed && !attachments.length) || !scope) return;

    stickRef.current = true;

    if (running || asking) {
      setDraft('');
      uploads.clear();
      let [, error] = await createQueued.mutate({
        message: {
          parts: [
            ...(trimmed ? [{ type: 'text' as const, text: trimmed }] : []),
            ...attachments.map(attachment => ({
              type: 'attachment' as const,
              attachmentId: attachment.id
            }))
          ]
        },
        modelId: selectedModelId,
        context: getMessageContext()
      });
      if (error) setDraft(current => current || trimmed);
      return;
    }

    if (!composerParentMessageId) return;

    setDraft('');
    setIsSubmitting(true);
    try {
      await history.submitMessage({
        text: trimmed,
        attachments,
        parentMessageId: composerParentMessageId,
        modelId: selectedModelId,
        context: getMessageContext()
      });
      uploads.clear();
    } catch {
      setDraft(current => current || trimmed);
    } finally {
      setIsSubmitting(false);
    }
  };

  let respondToApproval = async (
    approval: PendingApproval,
    decision: ApprovalDecision,
    remember?: ApprovalRemember
  ) => {
    let message = lastTurn?.assistantMessage;
    if (!message) return;

    stickRef.current = true;
    try {
      await history.respondToApprovals({
        messageId: message.id,
        responses: [{ toolCallId: approval.call.id, decision }],
        remember
      });
    } catch {}
  };

  let pickSkill = async (skill: PickedSkill) => {
    if (!scope) return;
    await attachSkill.mutate({ ...scope, skillId: skill.id });
  };

  let removeSkill = async (skillId: string) => {
    if (!scope) return;
    await detachSkill.mutate({ ...scope, skillId });
  };

  let stop = async () => {
    if (!scope || !lastTurn) return;
    let messageId = lastTurn.userMessage?.id ?? lastTurn.assistantMessage?.id;
    if (!messageId) return;
    await cancelMessage.mutate({ ...scope, assistantMessageId: messageId });
    history.refetch();
  };

  let answer = async (item: StateItemOf<'question'>, answers: AssistantQuestionAnswers) => {
    let message = lastTurn?.assistantMessage;
    if (!scope || !message) return;

    stickRef.current = true;
    let [result] = await answerQuestions.mutate({
      ...scope,
      assistantMessageId: message.id,
      toolCallId: item.toolCallId,
      answers
    });

    let requestId = result?.latestRequest?.id;
    if (requestId && result?.latestRequest?.status == 'pending')
      history.streamRequest(requestId);
  };

  let editQueued = async (message: AssistantQueuedMessage) => {
    let text = queuedMessageText(message);
    setDraft(current => (current.trim() ? `${current.trim()}\n${text}` : text));
    await deleteQueued.mutate({ queuedMessageId: message.id });
  };

  let sendQueued = async (message: AssistantQueuedMessage) => {
    stickRef.current = true;
    await sendQueuedNow.mutate({ queuedMessageId: message.id });
    history.refetch();
  };

  let removeQueued = (message: AssistantQueuedMessage) =>
    deleteQueued.mutate({ queuedMessageId: message.id });

  let regenerate = useCallback(
    async (turn: Turn) => {
      if (!scope || !turn.assistantMessage) return;

      stickRef.current = true;
      let [result] = await regenerateMessage.mutate({
        ...scope,
        assistantMessageId: turn.assistantMessage.id,
        modelId: selectedModelId
      });
      if (!result) return;

      if (turn.userMessage) history.setReferenceMessage(turn.userMessage.id);
      let requestId = result.latestRequest?.id ?? result.request?.id;
      if (requestId) history.streamRequest(requestId);
    },
    [scope, selectedModelId, history.setReferenceMessage, history.streamRequest]
  );

  let submitEdit = useCallback(
    async (message: AssistantConversationMessage, text: string) => {
      let parentMessageId =
        message.parentMessageId ?? history.conversation.data?.rootMessageId;
      if (!parentMessageId) return false;

      stickRef.current = true;
      try {
        await history.submitMessage({
          text,
          attachments: getMessageAttachments(message),
          parentMessageId,
          modelId: selectedModelId,
          context: getMessageContext()
        });
        return true;
      } catch {
        return false;
      }
    },
    [
      history.submitMessage,
      history.conversation.data?.rootMessageId,
      selectedModelId,
      isDashboardAgent
    ]
  );

  let openConversation = useCallback(
    (conversationId: string) => {
      if (p.onOpenConversation) {
        p.onOpenConversation(conversationId);
        return;
      }
      if (!organization.data || !instance.data) return;

      navigate(
        Paths.instance.assistantConversation(
          organization.data,
          instance.data.project,
          instance.data,
          conversationId
        )
      );
    },
    [p.onOpenConversation, organization.data, instance.data, navigate]
  );

  let isReadOnly = history.conversation.data?.origin == 'slack';

  let transcriptContext = useMemo<TranscriptContextValue | null>(
    () =>
      scope
        ? {
            scope,
            agent,
            orbVariant: preferences.orbVariant,
            verbosity: preferences.verbosity,
            capabilities,
            isBusy,
            readOnly: isReadOnly,
            getNode: messageId => history.currentNodesById.get(messageId),
            selectMessage: history.setReferenceMessage,
            openConversation,
            regenerate,
            submitEdit
          }
        : null,
    [
      scope,
      agent,
      preferences.orbVariant,
      preferences.verbosity,
      capabilities,
      isBusy,
      isReadOnly,
      history.currentNodesById,
      history.setReferenceMessage,
      openConversation,
      regenerate,
      submitEdit
    ]
  );

  let errorMessage = history.submitError ?? history.streamError;
  let showHero = !turns.length && !initialPrompt;

  return renderWithLoader(
    { organization, instance, conversation: history.conversation },
    { spaceTop: 80 }
  )(() => (
    <Stage ref={stageRef}>
      {(p.layout ?? 'page') == 'page' && (
        <ConversationHeader
          title={conversationTitle ?? 'New conversation'}
          agentName={agent.name}
          agentSlug={agent.slug}
          orbVariant={preferences.orbVariant}
          orbState={orbState}
          onOpenHistory={p.onOpenHistory}
          onNewConversation={p.onNewConversation}
          crumb={
            isDashboardAgent && (
              <ConversationProjectCrumb
                projectId={history.conversation.data?.assistantProjectId ?? null}
                navigation={p.projectNavigation}
              />
            )
          }
          actions={
            isDashboardAgent && (
              <Tooltip content="Files">
                <IconButton aria-label="Files" onClick={() => setIsFilesOpen(true)}>
                  <RiFolderLine />
                </IconButton>
              </Tooltip>
            )
          }
          menuItems={
            isDashboardAgent && assistantConversationId
              ? getConversationProjectMenuItems({
                  conversationId: assistantConversationId,
                  projectId: history.conversation.data?.assistantProjectId ?? null
                })
              : undefined
          }
        />
      )}

      <ScrollArea
        ref={scrollRef}
        onScroll={() => {
          let element = scrollRef.current;
          if (!element) return;
          stickRef.current =
            element.scrollHeight - element.scrollTop - element.clientHeight < 80;
        }}
      >
        {showHero ? (
          <HeroColumn $density={density}>
            <AssistantHero
              agentName={agent.name}
              agentSlug={agent.slug}
              orbVariant={preferences.orbVariant}
              suggestions={p.suggestions ?? defaultSuggestions}
              disabled={isBusy}
              onSelectSuggestion={suggestion => void sendText(suggestion.prompt, false)}
            />
          </HeroColumn>
        ) : (
          <Column $density={density}>
            {transcriptContext && (
              <AssistantAttachmentContext.Provider value={attachmentScope}>
                <AssistantTranscript turns={turns} context={transcriptContext} />
              </AssistantAttachmentContext.Provider>
            )}
            {errorMessage && (
              <TranscriptEnd>
                <ErrorCallout message={errorMessage} />
              </TranscriptEnd>
            )}
          </Column>
        )}
      </ScrollArea>

      {isReadOnly ? (
        <ReadOnlyNotice>
          This conversation happened in Slack. Continue it there.
        </ReadOnlyNotice>
      ) : (
        <Dock
          ref={composerRef}
          density={density}
          agentName={agent.shortName}
          agentSlug={agent.slug}
          orbVariant={preferences.orbVariant}
          orbState={orbState}
          queue={queue}
          onEditQueued={message => void editQueued(message)}
          onSendNowQueued={sendQueued}
          onRemoveQueued={removeQueued}
          todos={todos}
          turnId={lastTurn?.id ?? null}
          turnStatus={lastTurn?.status ?? null}
          question={asking ? question : null}
          approvals={running ? [] : approvals}
          approvalSubmitting={history.isRespondingToApprovals}
          approvalError={<history.approvalsMutator.RenderError />}
          onRespondApproval={(approval, decision, remember) =>
            void respondToApproval(approval, decision, remember)
          }
          questionSubmitting={answerQuestions.isLoading}
          onAnswer={(item, answers) => void answer(item, answers)}
          draft={draft}
          onDraftChange={setDraft}
          composerMode={composerMode}
          submitting={isSubmitting || createQueued.isLoading}
          stopping={cancelMessage.isLoading}
          onSend={() => void sendText(draft)}
          onStop={() => void stop()}
          modelOptions={modelOptions}
          selectedModelId={selectedModelId}
          onSelectModel={setSelectedModelId}
          modelSelectorDisabled={running}
          permission={permission}
          attachments={
            isDashboardAgent
              ? {
                  items: uploads.items,
                  errors: uploads.errors,
                  onAddFiles: uploads.addFiles,
                  onRemove: uploads.remove,
                  onDismissErrors: uploads.dismissErrors
                }
              : undefined
          }
          skills={
            isDashboardAgent && scope
              ? {
                  selected: skillChips,
                  onPick: skill => void pickSkill(skill),
                  onRemove: skillId => void removeSkill(skillId),
                  error: (
                    <>
                      <attachSkill.RenderError />
                      <detachSkill.RenderError />
                      <updatePreference.RenderError />
                      <uploads.RenderRemoveError />
                    </>
                  )
                }
              : undefined
          }
        />
      )}

      {isDashboardAgent && (
        <AssistantFilesPanel
          isOpen={isFilesOpen}
          onOpenChange={setIsFilesOpen}
          conversationId={assistantConversationId}
          projectId={history.conversation.data?.assistantProjectId ?? null}
        />
      )}
    </Stage>
  ));
};

export let AssistantConversationScene = (p: AssistantConversationSceneProps) => {
  let projectAssistantEnabled = useMetorialAssistantEnabled();
  if (!(p.enabled ?? projectAssistantEnabled)) return null;

  return <AssistantConversationSceneInner {...p} />;
};
