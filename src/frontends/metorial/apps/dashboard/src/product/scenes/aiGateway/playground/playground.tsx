import { useAiGatewayInferenceLog } from '@metorial/state';
import {
  Button,
  Callout,
  FloatingPopover,
  Input,
  OptionToggle,
  Text,
  theme
} from '@metorial/ui';
import {
  RiAddLine,
  RiChat3Line,
  RiChatNewLine,
  RiCloseLine,
  RiEqualizer2Line,
  RiLightbulbLine,
  RiMailLine,
  RiQuillPenLine,
  RiTableLine
} from '@remixicon/react';
import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { RequestPanel } from '../requests/requestPanel';
import { useGatewayAccess } from '../common/access';
import { gatewayDefaultModel } from '../common/codeTabs';
import { GatewayNotExposedCallout } from '../common/endpointCopy';
import { useGatewayVirtualModelOptions } from '../common/entityOptions';
import { useOpenRequest, useRequestPanelParam } from '../common/links';
import { LabLogo, VirtualModelIcon } from '../common/logos';
import { labSlugFromModel, ModelChip } from '../common/modelChip';
import { ModelPicker } from '../common/pickers';
import { GatewayStatusBanner } from '../common/statusBanner';
import { PlaygroundBlockerCallout, usePlaygroundAvailability } from './availability';
import { ChatComposer } from './composer';
import {
  FloatingBox,
  FloatingColumn,
  FloatingStack,
  PlaygroundBand,
  PlaygroundCanvas,
  PlaygroundColumn,
  PlaygroundFooterNote,
  PlaygroundNotices,
  PlaygroundRoot,
  PlaygroundTitle,
  PlaygroundTopBar,
  useIsCompact
} from './layout';
import { fromTurns } from './messages';
import type { PlaygroundAssistantMessage } from './messages';
import { ParameterFields, summarizeParams, useModelCapabilities } from './parameters';
import { fromReplayBody } from './replay';
import { ReplyMeta } from './replyMeta';
import type { PlaygroundImage } from './request';
import { usePlaygroundSession } from './session';
import {
  createPlaygroundState,
  loadPlaygroundState,
  type PlaygroundBoxId,
  type PlaygroundPaneState,
  savePlaygroundState,
  type PlaygroundState
} from './storage';
import { AssistantReply, ChatEmptyState, ChatMessages, type ChatSuggestion } from './thread';
import { useChatThread } from './useChatThread';

let persistDelayMs = 400;

let paneLabels = ['Model A', 'Model B'];

let suggestions: ChatSuggestion[] = [
  {
    id: 'explain',
    text: 'Explain optimistic vs. pessimistic locking in one paragraph.',
    icon: <RiLightbulbLine />
  },
  {
    id: 'table',
    text: 'Compare a monolith and microservices as a short table of trade-offs.',
    icon: <RiTableLine />
  },
  {
    id: 'email',
    text: 'Draft a friendly reply to a customer asking for a refund after the 30-day window.',
    icon: <RiMailLine />
  },
  {
    id: 'haiku',
    text: 'Write a haiku about distributed systems.',
    icon: <RiQuillPenLine />
  }
];

type PaneSettings = Omit<PlaygroundPaneState, 'messages'>;

type PlaygroundSettings = Omit<PlaygroundState, 'panes'> & { panes: PaneSettings[] };

let PlaygroundMain = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
`;

let ModelRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;

  > :nth-child(2) {
    flex: 1;
    min-width: 0;
  }
`;

let ModelRowLabel = styled.span`
  flex: 0 0 auto;
  width: 16px;
  font-size: 12px;
  font-weight: 600;
  color: ${theme.colors.gray650};
  text-align: center;
`;

let Panes = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
`;

let Pane = styled.div`
  flex: 1 1 0;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;

  &:last-child {
    --scroll-reserve: var(--playground-reserve, 0px);
    flex-basis: var(--scroll-reserve);
  }

  & + & {
    border-left: 1px solid ${theme.colors.gray300};
  }
`;

let PaneHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 36px;
  padding: 0 24px 6px;

  ${Pane}:last-child > & {
    padding-right: calc(24px + var(--scroll-reserve, 0px));
  }
`;

let toSettings = (state: PlaygroundState): PlaygroundSettings => ({
  ...state,
  panes: state.panes.map(({ messages: _, ...pane }) => pane)
});

let loadInitialState = (instanceId: string, model: string | null) => {
  let state = loadPlaygroundState(instanceId) ?? createPlaygroundState();
  let first = model ?? state.panes[0].model ?? gatewayDefaultModel;
  let switched = model && model != state.panes[0].model;

  return {
    ...state,
    panes: [
      { ...state.panes[0], model: first, messages: switched ? [] : state.panes[0].messages },
      state.panes[1]
    ]
  };
};

export let PlaygroundScene = ({ instanceId }: { instanceId: string }) => {
  let access = useGatewayAccess();
  let rootRef = useRef<HTMLDivElement | null>(null);
  let compact = useIsCompact(rootRef);
  let [settingsOpen, setSettingsOpen] = useState(false);
  let availability = usePlaygroundAvailability();
  let session = usePlaygroundSession(instanceId);
  let virtualModels = useGatewayVirtualModelOptions(instanceId, { value: 'slug' });

  let [searchParams, setSearchParams] = useSearchParams();
  let modelParam = searchParams.get('model');
  let fromParam = searchParams.get('from');

  let [initial] = useState(() => loadInitialState(instanceId, modelParam));
  let [settings, setSettings] = useState<PlaygroundSettings>(() => toSettings(initial));
  let [text, setText] = useState('');
  let [images, setImages] = useState<PlaygroundImage[]>([]);
  let [notice, setNotice] = useState<string | null>(null);

  let threadA = useChatThread(initial.panes[0].messages);
  let threadB = useChatThread(initial.panes[1].messages);
  let threads = [threadA, threadB];

  let [requestId, setRequestId] = useRequestPanelParam();
  let openRequest = useOpenRequest({ hostsPanel: true });

  let isVirtual = (slug: string | null) =>
    !!slug && virtualModels.items.some(item => item.id == slug);

  let capabilities = [
    useModelCapabilities(
      instanceId,
      settings.panes[0].model,
      isVirtual(settings.panes[0].model)
    ),
    useModelCapabilities(
      instanceId,
      settings.panes[1].model,
      isVirtual(settings.panes[1].model)
    )
  ];

  let activePanes = settings.compare ? [0, 1] : [0];
  let editedPane = settings.compare ? settings.activePane : 0;
  let edited = settings.panes[editedPane];

  let updateSettings = (patch: Partial<PlaygroundSettings>) =>
    setSettings(current => ({ ...current, ...patch }));

  let updatePane = (index: number, patch: Partial<PaneSettings>) =>
    setSettings(current => ({
      ...current,
      panes: current.panes.map((pane, i) => (i == index ? { ...pane, ...patch } : pane))
    }));

  useEffect(() => {
    let timeout = setTimeout(
      () =>
        savePlaygroundState(instanceId, {
          ...settings,
          panes: settings.panes.map((pane, i) => ({ ...pane, messages: threads[i].messages }))
        }),
      persistDelayMs
    );

    return () => clearTimeout(timeout);
  }, [instanceId, settings, threadA.messages, threadB.messages]);

  useEffect(() => {
    if (modelParam && modelParam != settings.panes[0].model) {
      updatePane(0, { model: modelParam });
    }
  }, [modelParam]);

  let firstModel = settings.panes[0].model;
  useEffect(() => {
    if (fromParam || !firstModel || firstModel == modelParam) return;

    setSearchParams(
      current => {
        let next = new URLSearchParams(current);
        next.set('model', firstModel);
        return next;
      },
      { replace: true }
    );
  }, [firstModel]);

  let fromLog = useAiGatewayInferenceLog(access.canReadLogs ? instanceId : null, fromParam, {
    includeContent: true
  });

  useEffect(() => {
    if (!fromParam) return;

    if (!access.scopes.isLoading && !access.canReadLogs) {
      setNotice(
        "You don't have access to request logs, so that request can't be opened here."
      );
    } else if (fromLog.error) {
      setNotice("That request couldn't be loaded. It may have expired.");
    } else if (fromLog.data) {
      let log = fromLog.data;
      let conversation = log.replayBody ? fromReplayBody(log.dialect, log.replayBody) : null;

      if (!conversation) {
        setNotice(
          "This request was logged without its content, so it can't be opened in the playground."
        );
      } else {
        let model = conversation.model ?? log.requestedModel;

        threadA.stop();
        threadB.stop();
        threadA.setMessages(fromTurns(conversation.turns, model));
        threadB.setMessages([]);
        setSettings(current => ({
          ...current,
          compare: false,
          activePane: 0,
          systemPrompt: conversation.systemPrompt,
          panes: [{ model, params: conversation.params }, current.panes[1]]
        }));
        setNotice(null);
      }
    } else {
      return;
    }

    setSearchParams(
      current => {
        let next = new URLSearchParams(current);
        next.delete('from');
        return next;
      },
      { replace: true }
    );
  }, [fromParam, fromLog.data, fromLog.error, access.canReadLogs, access.scopes.isLoading]);

  let sessionBlocked = session.failure?.status == 412 || session.failure?.status == 403;
  let blocked = !!availability.blocker || sessionBlocked;
  let isStreaming = threads.some(thread => thread.isStreaming);
  let missingModel = activePanes.some(index => !settings.panes[index].model);
  let acceptsImages = activePanes.every(index => capabilities[index].acceptsImages);
  let isEmpty = threads.every(thread => thread.messages.length == 0);

  let send = (override?: string) => {
    let message = override ?? text;
    if (blocked || missingModel || isStreaming) return;
    if (!message.trim() && !images.length) return;

    for (let index of activePanes) {
      let pane = settings.panes[index];
      if (!pane.model) continue;

      threads[index].send(
        { text: message.trim(), images: acceptsImages ? images : [] },
        {
          model: pane.model,
          systemPrompt: settings.systemPrompt,
          params: pane.params,
          getSession: session.getSession
        }
      );
    }

    setText('');
    setImages([]);
  };

  let stop = () => threads.forEach(thread => thread.stop());

  let clear = () => {
    threads.forEach(thread => thread.clear());
    setNotice(null);
  };

  let toggleCompare = () => {
    let compare = !settings.compare;
    updateSettings({
      compare,
      activePane: compare && !settings.panes[1].model ? 1 : 0
    });
  };

  let isOpen = (id: PlaygroundBoxId) => !settings.collapsed.includes(id);

  let toggleBox = (id: PlaygroundBoxId) =>
    setSettings(current => ({
      ...current,
      collapsed: current.collapsed.includes(id)
        ? current.collapsed.filter(entry => entry != id)
        : [...current.collapsed, id]
    }));

  let replyAvatar = (message: PlaygroundAssistantMessage) =>
    !message.servedModel && isVirtual(message.requestedModel) ? (
      <VirtualModelIcon size={24} />
    ) : (
      <LabLogo
        lab={labSlugFromModel(message.servedModel ?? message.requestedModel)}
        size={24}
      />
    );

  let composerPlaceholder = blocked
    ? 'Sending is unavailable'
    : missingModel
      ? `Choose ${settings.compare ? 'both models' : 'a model'} to start`
      : settings.compare
        ? 'Send a message to both models…'
        : 'Send a message…';

  let renderPane = (index: number) => {
    let pane = settings.panes[index];
    let thread = threads[index];

    return (
      <Pane key={index}>
        {settings.compare && (
          <PaneHeader>
            {pane.model ? (
              <ModelChip slug={pane.model} virtualModel={isVirtual(pane.model)} link={false} />
            ) : (
              <Text size="1" color="gray600">
                Choose {paneLabels[index]} in the Model box.
              </Text>
            )}
            <Text size="1" color="gray600">
              {paneLabels[index]}
            </Text>
          </PaneHeader>
        )}

        <ChatMessages
          variant="canvas"
          messages={thread.messages}
          empty={
            index == 0 ? (
              <ChatEmptyState
                icon={<RiChat3Line />}
                title={
                  settings.compare ? 'Compare models side by side' : 'Chat with any model'
                }
                description={
                  settings.compare
                    ? 'Each message goes to both models with the same system prompt and history.'
                    : 'Try any model or virtual model against your real routing, connections and limits.'
                }
                suggestions={settings.compare ? undefined : suggestions}
                disabled={blocked || missingModel}
                onSuggestion={suggestion => send(suggestion.text)}
              />
            ) : null
          }
          renderReply={message => (
            <AssistantReply
              message={message}
              avatar={replyAvatar(message)}
              footer={
                <ReplyMeta
                  instanceId={instanceId}
                  message={message}
                  canReadLogs={access.canReadLogs}
                  onViewRequest={openRequest}
                />
              }
            />
          )}
        />
      </Pane>
    );
  };

  let notices = (
    <>
      <GatewayStatusBanner config={access.config.data} />

      {availability.blocker ? (
        <PlaygroundBlockerCallout
          blocker={availability.blocker}
          instanceId={instanceId}
          canWrite={access.canWrite}
        />
      ) : session.failure?.status == 412 ? (
        <GatewayNotExposedCallout />
      ) : session.failure?.status == 403 ? (
        <PlaygroundBlockerCallout
          blocker="no_write"
          instanceId={instanceId}
          canWrite={false}
        />
      ) : null}

      {notice && <Callout color="gray">{notice}</Callout>}
    </>
  );

  let modelSummary = settings.compare ? (
    '2 models'
  ) : settings.panes[0].model ? (
    <ModelChip
      slug={settings.panes[0].model}
      virtualModel={isVirtual(settings.panes[0].model)}
      link={false}
    />
  ) : (
    'None'
  );

  let renderModelPicker = (index: number) => (
    <ModelPicker
      instanceId={instanceId}
      hideLabel
      label={settings.compare ? paneLabels[index] : 'Model'}
      value={settings.panes[index].model}
      disabled={isStreaming}
      onChange={model => updatePane(index, { model })}
    />
  );

  let boxes = (
    <FloatingStack>
      <FloatingBox
        title="Model"
        summary={modelSummary}
        open={isOpen('model')}
        onToggle={() => toggleBox('model')}
        flat={compact}
      >
        {settings.compare ? (
          <>
            {[0, 1].map(index => (
              <ModelRow key={index}>
                <ModelRowLabel>{index == 0 ? 'A' : 'B'}</ModelRowLabel>
                {renderModelPicker(index)}
                {index == 1 && (
                  <Button
                    type="button"
                    size="2"
                    variant="ghost"
                    iconLeft={<RiCloseLine />}
                    aria-label="Stop Comparing"
                    title="Stop Comparing"
                    disabled={isStreaming}
                    onClick={toggleCompare}
                  />
                )}
              </ModelRow>
            ))}
          </>
        ) : (
          <>
            {renderModelPicker(0)}
            <div>
              <Button
                type="button"
                size="1"
                variant="ghost"
                iconLeft={<RiAddLine />}
                disabled={isStreaming}
                onClick={toggleCompare}
              >
                Compare With Another Model
              </Button>
            </div>
          </>
        )}
      </FloatingBox>

      <FloatingBox
        title="System Prompt"
        summary={settings.systemPrompt.trim().split('\n')[0] || 'None'}
        open={isOpen('systemPrompt')}
        onToggle={() => toggleBox('systemPrompt')}
        flat={compact}
      >
        <Input
          as="textarea"
          label="System Prompt"
          hideLabel
          minRows={3}
          maxRows={10}
          placeholder="You are a helpful assistant."
          value={settings.systemPrompt}
          onChange={event => updateSettings({ systemPrompt: event.target.value })}
        />
        {settings.compare && (
          <Text size="1" color="gray600">
            Shared by both models.
          </Text>
        )}
      </FloatingBox>

      <FloatingBox
        title="Parameters"
        summary={summarizeParams(edited.params, capabilities[editedPane])}
        open={isOpen('parameters')}
        onToggle={() => toggleBox('parameters')}
        flat={compact}
      >
        {settings.compare && (
          <OptionToggle
            fullWidth
            size="1"
            itemMinWidth={0}
            ariaLabel="Model to configure"
            value={String(settings.activePane)}
            onChange={value => updateSettings({ activePane: value == '1' ? 1 : 0 })}
            items={paneLabels.map((label, index) => ({ id: String(index), label }))}
          />
        )}

        <ParameterFields
          value={edited.params}
          capabilities={capabilities[editedPane]}
          onChange={params => updatePane(editedPane, { params })}
        />
      </FloatingBox>
    </FloatingStack>
  );

  return (
    <PlaygroundRoot ref={rootRef}>
      <PlaygroundCanvas $compact={compact}>
        <PlaygroundTopBar>
          <PlaygroundTitle>
            <h1>Playground</h1>
            <Button
              type="button"
              size="1"
              variant="ghost"
              iconLeft={<RiChatNewLine />}
              disabled={isEmpty || isStreaming}
              onClick={clear}
            >
              New Chat
            </Button>
          </PlaygroundTitle>

          {compact && (
            <FloatingPopover
              open={settingsOpen}
              onOpenChange={setSettingsOpen}
              side="bottom"
              align="end"
              width={320}
              trigger={
                <Button
                  type="button"
                  size="2"
                  variant="outline"
                  iconLeft={<RiEqualizer2Line />}
                >
                  Settings
                </Button>
              }
            >
              <div style={{ padding: 10 }}>{boxes}</div>
            </FloatingPopover>
          )}
        </PlaygroundTopBar>

        {(access.config.data?.disabled ||
          access.config.data?.billingRestriction ||
          availability.blocker ||
          sessionBlocked ||
          notice) && (
          <PlaygroundBand>
            <PlaygroundNotices>{notices}</PlaygroundNotices>
          </PlaygroundBand>
        )}

        <PlaygroundMain>
          <Panes>{activePanes.map(renderPane)}</Panes>
        </PlaygroundMain>

        <PlaygroundBand>
          <PlaygroundColumn>
            <ChatComposer
              framed={false}
              value={text}
              onChange={setText}
              onSend={() => send()}
              onStop={stop}
              isStreaming={isStreaming}
              disabled={blocked || missingModel}
              placeholder={composerPlaceholder}
              allowImages={acceptsImages}
              images={images}
              onImagesChange={setImages}
            />
            <PlaygroundFooterNote>
              Requests go through your real routing and limits, show up in Requests and are
              billed like any other.
            </PlaygroundFooterNote>
          </PlaygroundColumn>
        </PlaygroundBand>
      </PlaygroundCanvas>

      {!compact && <FloatingColumn aria-label="Playground settings">{boxes}</FloatingColumn>}

      <RequestPanel inferenceLogId={requestId} onClose={() => setRequestId(null)} />
    </PlaygroundRoot>
  );
};
