import {
  useAnswerAssistantQuestions,
  useMetorialAssistantEnabled,
  useRegenerateAssistantMessage,
  clearSkillAssistantReviewPending,
  hasSkillAssistantReviewPending,
  takeQueuedSkillAssistantPrompt,
  useSecurityReviewGenerationEnabled,
  useSkillAssistant,
  useSkillAssistantWorkspace,
  useSkillSecurityReview,
  useSkillSecurityReviewsEnabled,
  type AssistantConversationMessage,
  type AssistantQuestionAnswers,
  type SkillAssistantRequestContext
} from '@metorial/state';
import { floatingTokens, Menu, theme, Tooltip } from '@metorial/ui';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiChatHistoryLine,
  RiEditLine,
  RiEyeLine
} from '@remixicon/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { AgentOrb } from './agentOrb';
import { Composer } from './dock/composer';
import { QuestionCard, useQuestionState } from './dock/question';
import { TodoTray } from './dock/tray';
import { getAgentShortName } from './layout';
import { useAgentPreferences } from './preferences';
import { Collapse, IconButton } from './primitives';
import {
  AssistantTranscript,
  buildTurns,
  latestTodos,
  pendingQuestion,
  type StateItemOf,
  type TranscriptContextValue,
  type Turn
} from './transcript';

type StoredConversation = { id: string; title: string; createdAt: number };

let maxStoredConversations = 20;
let conversationsStorageKey = (skillId: string) =>
  `metorial:skill-assistant:conversations:${skillId}`;

let readStoredConversations = (skillId: string): StoredConversation[] => {
  try {
    let parsed = JSON.parse(
      window.localStorage.getItem(conversationsStorageKey(skillId)) ?? '[]'
    );
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

let writeStoredConversations = (skillId: string, conversations: StoredConversation[]) => {
  try {
    window.localStorage.setItem(
      conversationsStorageKey(skillId),
      JSON.stringify(conversations.slice(0, maxStoredConversations))
    );
  } catch {}
};

let skillDocumentPath = /(^|\/)SKILL\.md$/i;

let largePanelHeight = 'min(68vh, 680px)';
let panelEase = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

let panelAnimationMs = 240;

let panelIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: none;
  }
`;

let panelOut = keyframes`
  from {
    opacity: 1;
    transform: none;
  }
  to {
    opacity: 0;
    transform: translateY(10px) scale(0.98);
  }
`;

let DockRoot = styled.div<{ $large?: boolean }>`
  position: absolute;
  left: calc(50% + var(--canvas-center-shift, 0px));
  bottom: 16px;
  z-index: 30;
  display: flex;
  flex-direction: column;
  width: min(
    ${p => (p.$large ? '840px' : '640px')},
    calc(100% - 32px - 2 * var(--canvas-center-shift, 0px))
  );
  transform: translateX(-50%);
  pointer-events: none;
  transition:
    left 0.3s cubic-bezier(0.2, 0.8, 0.2, 1),
    width 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);

  & > * {
    pointer-events: auto;
  }
`;

let Panel = styled.div<{ $large?: boolean; $closing?: boolean }>`
  display: flex;
  flex-direction: column;
  min-height: ${p => (p.$large ? largePanelHeight : '0px')};
  max-height: ${p => (p.$large ? largePanelHeight : 'min(60vh, 560px)')};
  transition:
    min-height 0.6s ${panelEase},
    max-height 0.6s ${panelEase};
  transform-origin: bottom center;
  animation: ${p =>
    p.$closing
      ? css`
          ${panelOut} ${panelAnimationMs}ms ${panelEase} forwards
        `
      : css`
          ${panelIn} ${panelAnimationMs}ms ${panelEase}
        `};
  pointer-events: ${p => (p.$closing ? 'none' : 'auto')};

  @media (prefers-reduced-motion: reduce) {
    animation-duration: 0.01ms;
  }
  margin-bottom: 10px;
  border: 1px solid ${floatingTokens.border};
  border-radius: 14px;
  background: ${theme.colors.background};
  box-shadow: ${floatingTokens.shadow};
  overflow: hidden;
`;

let PanelHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px 8px 14px;
  border-bottom: 1px solid ${theme.colors.gray300};
`;

let PanelTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  color: ${theme.colors.gray900};

  span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

let PanelActions = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
`;

let PanelScroll = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0 16px 12px;
  font-size: 14px;
  color: ${theme.colors.foreground};
`;

let DockStack = styled.div`
  --bleed: 12px;
  display: flex;
  flex-direction: column;

  & > * + * {
    margin-top: 0;
  }
`;

let FloatingSurface = styled.div`
  border-radius: 14px;
  box-shadow: ${floatingTokens.shadow};
`;

let ModeChip = styled.span<{ 'data-mode': 'edit' | 'read' }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  height: 22px;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 500;
  background: ${p =>
    p['data-mode'] == 'edit'
      ? `color-mix(in srgb, ${theme.colors.blue800} 9%, white)`
      : theme.colors.gray250};
  color: ${p => (p['data-mode'] == 'edit' ? theme.colors.blue800 : theme.colors.gray700)};
`;

let skillCapabilities = { todos: true, questions: true };

let SkillAssistantDockInner = () => {
  let workspace = useSkillAssistantWorkspace();
  let skillId = workspace?.skillId;
  let document = workspace?.document ?? null;

  let [storedConversations, setStoredConversations] = useState<StoredConversation[]>([]);
  let [conversationId, setConversationId] = useState<string | null>(null);
  let [draft, setDraft] = useState('');
  let [expanded, setExpanded] = useState(false);
  let pendingTitleRef = useRef('');
  let initialRunPhaseRef = useRef<'idle' | 'pending' | 'running' | 'done'>('idle');
  let scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!skillId) return;
    let stored = readStoredConversations(skillId);
    setStoredConversations(stored);
    setConversationId(stored[0]?.id ?? null);
  }, [skillId]);

  let onConversationCreated = useCallback(
    (id: string) => {
      if (!skillId) return;
      setConversationId(id);
      setStoredConversations(current => {
        let next = [
          {
            id,
            title: pendingTitleRef.current.slice(0, 80) || 'New chat',
            createdAt: Date.now()
          },
          ...current.filter(conversation => conversation.id != id)
        ];
        writeStoredConversations(skillId, next);
        return next;
      });
    },
    [skillId]
  );

  let assistant = useSkillAssistant({
    organizationId: workspace?.organizationId,
    instanceId: workspace?.instanceId,
    skillId,
    documentId: document?.documentId,
    conversationId,
    onConversationCreated
  });

  let canEdit = !!workspace?.canWrite && (document ? document.canWrite : true);
  let preferences = useAgentPreferences();
  let answerQuestions = useAnswerAssistantQuestions();
  let regenerateMessage = useRegenerateAssistantMessage();
  let history = assistant.history;
  let lastLiveRequestIdRef = useRef<string | null>(null);
  if (history.activeRequestId) lastLiveRequestIdRef.current = history.activeRequestId;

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
  let question = lastTurn?.status == 'waiting' ? pendingQuestion(lastTurn.items) : null;
  let todos = lastTurn ? latestTodos(lastTurn.items) : null;
  let [composing, setComposing] = useState(false);
  let [questionState, setQuestionState] = useQuestionState(question);

  useEffect(() => setComposing(false), [question?.id]);

  let agentName = history.conversation.data?.assistant.name ?? 'Skills Assistant';
  let agent = useMemo(
    () => ({ name: agentName, shortName: getAgentShortName(agentName), slug: 'skills' }),
    [agentName]
  );
  let scope = useMemo(() => {
    let organizationId = workspace?.organizationId ?? workspace?.instanceId;
    if (!organizationId || !workspace?.instanceId || !assistant.conversationId) return null;
    return {
      organizationId,
      instanceId: workspace.instanceId,
      assistantConversationId: assistant.conversationId
    };
  }, [workspace?.organizationId, workspace?.instanceId, assistant.conversationId]);

  useEffect(() => {
    if (document && assistant.documentEdits.length)
      document.applyEdits(assistant.documentEdits);
  }, [assistant.documentEdits, document]);

  let messageCount = assistant.history.currentMessages.filter(
    message => message.type != 'root'
  ).length;

  useEffect(() => {
    let element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [turns, history.liveSnapshotIndex, messageCount, expanded, question?.id]);

  let composerRef = useRef<HTMLDivElement | null>(null);
  let reportDockHeight = workspace?.reportDockHeight;

  useEffect(() => {
    let element = composerRef.current;
    if (!element || !reportDockHeight) return;

    let report = () =>
      reportDockHeight(Math.ceil(element!.getBoundingClientRect().height) + 16);
    report();

    let observer = new ResizeObserver(report);
    observer.observe(element);

    return () => {
      observer.disconnect();
      reportDockHeight(0);
    };
  }, [reportDockHeight]);

  let sendText = async (text: string): Promise<boolean> => {
    if (!text || assistant.isBusy || !workspace) return false;

    let context = requestContext();

    pendingTitleRef.current = text;
    setDraft('');
    setExpanded(true);

    try {
      await assistant.send({ text, context });
      return true;
    } catch {
      setDraft(current => current || text);
      return false;
    }
  };

  let submit = () => void sendText(draft.trim());

  let requestContext = (): SkillAssistantRequestContext =>
    document
      ? {
          mode: 'document',
          documentId: document.documentId,
          placement: 'chat',
          ...document.getRequestContext()
        }
      : { mode: 'skill', placement: 'chat' };

  let answer = async (item: StateItemOf<'question'>, answers: AssistantQuestionAnswers) => {
    let message = lastTurn?.assistantMessage;
    if (!scope || !message) return;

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

  let regenerate = useCallback(
    async (turn: Turn) => {
      if (!scope || !turn.assistantMessage) return;

      let [result] = await regenerateMessage.mutate({
        ...scope,
        assistantMessageId: turn.assistantMessage.id
      });
      if (!result) return;

      if (turn.userMessage) history.setReferenceMessage(turn.userMessage.id);
      let requestId = result.latestRequest?.id ?? result.request?.id;
      if (requestId) history.streamRequest(requestId);
    },
    [scope, history.setReferenceMessage, history.streamRequest]
  );

  let submitEdit = useCallback(
    async (message: AssistantConversationMessage, text: string) => {
      let parentMessageId =
        message.parentMessageId ?? history.conversation.data?.rootMessageId;
      if (!parentMessageId || !text) return false;

      try {
        await assistant.send({ text, context: requestContext(), parentMessageId });
        return true;
      } catch {
        return false;
      }
    },
    [assistant.send, history.conversation.data?.rootMessageId, document]
  );

  let transcriptContext = useMemo<TranscriptContextValue | null>(
    () =>
      scope
        ? {
            scope,
            agent,
            orbVariant: preferences.orbVariant,
            verbosity: preferences.verbosity,
            capabilities: skillCapabilities,
            isBusy: assistant.isBusy,
            getNode: messageId => history.currentNodesById.get(messageId),
            selectMessage: history.setReferenceMessage,
            openConversation: () => {},
            regenerate,
            submitEdit
          }
        : null,
    [
      scope,
      agent,
      preferences.orbVariant,
      preferences.verbosity,
      assistant.isBusy,
      history.currentNodesById,
      history.setReferenceMessage,
      regenerate,
      submitEdit
    ]
  );

  let sendTextRef = useRef(sendText);
  sendTextRef.current = sendText;
  let hasWorkspace = !!workspace;

  useEffect(() => {
    if (!skillId || !hasWorkspace) return;

    let queuedPrompt = takeQueuedSkillAssistantPrompt(skillId);
    if (!queuedPrompt) return;

    initialRunPhaseRef.current = 'pending';
    void sendTextRef.current(queuedPrompt).then(sent => {
      if (!sent) finishInitialGenerationRef.current?.();
    });
  }, [skillId, hasWorkspace]);

  let isInitialGeneration = !!workspace?.isInitialGeneration;
  let finishInitialGeneration = workspace?.finishInitialGeneration;
  let finishInitialGenerationRef = useRef(finishInitialGeneration);
  finishInitialGenerationRef.current = finishInitialGeneration;

  let hasEditedSkillDocument = assistant.history.liveItems.some(item => {
    if (item.type == 'files/write') return skillDocumentPath.test(item.path);
    if (item.type == 'document/edit') return item.operations.length > 0;
    if (item.type == 'skill/changes') {
      return item.changes.some(change => skillDocumentPath.test(change.path));
    }
    return false;
  });

  useEffect(() => {
    if (isInitialGeneration && hasEditedSkillDocument) finishInitialGeneration?.();
  }, [isInitialGeneration, hasEditedSkillDocument, finishInitialGeneration]);

  let panelOpen = expanded && (!!conversationId || isInitialGeneration);
  let [panelMounted, setPanelMounted] = useState(panelOpen);

  useEffect(() => {
    if (panelOpen) {
      setPanelMounted(true);
      return;
    }

    let timeout = setTimeout(() => setPanelMounted(false), panelAnimationMs);
    return () => clearTimeout(timeout);
  }, [panelOpen]);

  let securityReviewsEnabled = useSkillSecurityReviewsEnabled();
  let canGenerateSecurityReview = useSecurityReviewGenerationEnabled();
  let securityReview = useSkillSecurityReview(workspace?.instanceId, skillId);
  let reassessSecurityReview = securityReview.useReassessMutator();
  let shouldReviewRef = useRef(false);
  shouldReviewRef.current =
    securityReviewsEnabled && canGenerateSecurityReview && !!workspace?.canWrite;
  let reassessRef = useRef(reassessSecurityReview.mutate);
  reassessRef.current = reassessSecurityReview.mutate;

  useEffect(() => {
    if (initialRunPhaseRef.current == 'pending' && assistant.isBusy) {
      initialRunPhaseRef.current = 'running';
    } else if (initialRunPhaseRef.current == 'running' && !assistant.isBusy) {
      initialRunPhaseRef.current = 'done';
      finishInitialGenerationRef.current?.();
    }
  }, [assistant.isBusy]);

  useEffect(() => {
    if (!skillId || !hasSkillAssistantReviewPending(skillId)) return;

    if (assistant.status == 'failed' || assistant.status == 'cancelled') {
      clearSkillAssistantReviewPending(skillId);
    } else if (assistant.status == 'completed') {
      clearSkillAssistantReviewPending(skillId);
      if (shouldReviewRef.current) {
        void reassessRef.current().then(([, error]) => {
          if (error) console.warn('Unable to start the skill security review', error);
        });
      }
    }
  }, [assistant.status, skillId]);

  let startNewChat = () => {
    assistant.startNewConversation();
    setConversationId(null);
    setExpanded(false);
  };

  let historyItems = useMemo(
    () =>
      storedConversations.map(conversation => ({
        id: conversation.id,
        label: conversation.title
      })),
    [storedConversations]
  );

  if (!workspace) return null;

  let placeholder = document
    ? canEdit
      ? 'Ask the assistant to edit or explain this document…'
      : 'Ask a question about this document…'
    : canEdit
      ? 'Ask the assistant to work on this skill…'
      : 'Ask a question about this skill…';

  let asking = !!question && !assistant.isBusy;

  return (
    <DockRoot $large={isInitialGeneration}>
      {panelMounted && (
        <Panel $large={isInitialGeneration} $closing={!panelOpen}>
          <PanelHeader>
            <PanelTitle>
              <AgentOrb
                size={16}
                state={assistant.isBusy ? 'working' : asking ? 'listening' : 'idle'}
                variant={preferences.orbVariant}
                assistantSlug={agent.slug}
              />
              <span>{history.conversation.data?.title?.trim() || agent.name}</span>
            </PanelTitle>
            <PanelActions>
              {historyItems.length > 1 && (
                <Menu
                  items={historyItems}
                  onItemClick={id => {
                    assistant.startNewConversation();
                    setConversationId(id);
                  }}
                >
                  <IconButton type="button" aria-label="Previous Chats">
                    <RiChatHistoryLine />
                  </IconButton>
                </Menu>
              )}
              <Tooltip content="New Chat">
                <IconButton type="button" aria-label="New Chat" onClick={startNewChat}>
                  <RiAddLine />
                </IconButton>
              </Tooltip>
              <Tooltip content="Collapse">
                <IconButton
                  type="button"
                  aria-label="Collapse"
                  onClick={() => setExpanded(false)}
                >
                  <RiArrowDownSLine />
                </IconButton>
              </Tooltip>
            </PanelActions>
          </PanelHeader>
          <PanelScroll ref={scrollRef}>
            {transcriptContext && (
              <AssistantTranscript turns={turns} context={transcriptContext} />
            )}
          </PanelScroll>
        </Panel>
      )}

      <DockStack
        ref={composerRef}
        onFocus={() => conversationId && messageCount > 0 && setExpanded(true)}
      >
        <Collapse open={!!todos?.length} duration={0.34}>
          {todos && (
            <TodoTray
              todos={todos}
              turnId={lastTurn?.id ?? null}
              turnStatus={lastTurn?.status ?? null}
              asking={asking}
            />
          )}
        </Collapse>

        {asking && question && !composing ? (
          <FloatingSurface>
            <QuestionCard
              item={question}
              state={questionState}
              onStateChange={state => setQuestionState(current => ({ ...current, ...state }))}
              agentName={agent.shortName}
              agentSlug={agent.slug}
              orbVariant={preferences.orbVariant}
              compact
              submitting={answerQuestions.isLoading}
              onSubmit={answers => void answer(question, answers)}
              onCompose={() => setComposing(true)}
            />
          </FloatingSurface>
        ) : (
          <FloatingSurface>
            <Composer
              value={draft}
              onChange={setDraft}
              mode={assistant.isBusy ? 'running' : turns.length ? 'idle' : 'empty'}
              submitting={assistant.status == 'sending'}
              stopping={assistant.isCancelling || assistant.status == 'sending'}
              onSend={submit}
              onStop={() => void assistant.cancel()}
              agentName={agent.shortName}
              agentSlug={agent.slug}
              orbVariant={preferences.orbVariant}
              orbState={assistant.isBusy ? 'working' : 'idle'}
              modelOptions={[]}
              onSelectModel={() => {}}
              placeholder={placeholder}
              allowQueue={false}
              footerExtra={
                <Tooltip
                  content={
                    canEdit
                      ? 'The assistant can edit this skill'
                      : 'You have read-only access, so the assistant can only answer questions'
                  }
                >
                  <ModeChip data-mode={canEdit ? 'edit' : 'read'}>
                    {canEdit ? <RiEditLine size={12} /> : <RiEyeLine size={12} />}
                    {canEdit ? 'Can edit' : 'Read-only'}
                  </ModeChip>
                </Tooltip>
              }
            />
          </FloatingSurface>
        )}
      </DockStack>
    </DockRoot>
  );
};

export let SkillAssistantDock = () => {
  let enabled = useMetorialAssistantEnabled();
  if (!enabled) return null;

  return <SkillAssistantDockInner />;
};
