import { useAiGatewayInferenceLog } from '@metorial/state';
import {
  Button,
  Callout,
  Flex,
  Input,
  KeyValueInput,
  OptionToggle,
  Select,
  Text,
  theme
} from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import {
  RiChat3Line,
  RiCodeSSlashLine,
  RiDeleteBinLine,
  RiLayoutColumnLine,
  RiLightbulbLine,
  RiMailLine,
  RiTableLine,
  RiQuillPenLine
} from '@remixicon/react';
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { RequestPanel } from '../requests/requestPanel';
import { useGatewayAccess } from '../common/access';
import { gatewayDefaultModel } from '../common/codeTabs';
import { GatewayNotExposedCallout } from '../common/endpointCopy';
import { useGatewayVirtualModelOptions } from '../common/entityOptions';
import { useOpenRequest, useRequestPanelParam } from '../common/links';
import { ModelChip } from '../common/modelChip';
import { ModelPicker } from '../common/pickers';
import { PlaygroundBlockerCallout, usePlaygroundAvailability } from './availability';
import { ChatComposer } from './composer';
import { fromTurns, toTurns } from './messages';
import { ParameterFields, useModelCapabilities } from './parameters';
import { fromReplayBody } from './replay';
import { ReplyMeta } from './replyMeta';
import {
  buildChatBody,
  type PlaygroundCacheMode,
  type PlaygroundImage,
  type PlaygroundTurn,
  toMetadata
} from './request';
import { usePlaygroundSession } from './session';
import {
  createPlaygroundState,
  loadPlaygroundState,
  type PlaygroundPaneState,
  savePlaygroundState,
  type PlaygroundState
} from './storage';
import {
  AssistantReply,
  ChatEmptyState,
  ChatFrame,
  ChatHeaderBar,
  ChatHeaderGroup,
  ChatMessages,
  type ChatSuggestion
} from './thread';
import { useChatThread } from './useChatThread';
import { showPlaygroundCode } from './viewCode';

let persistDelayMs = 400;

let paneLabels = ['Model A', 'Model B'];

let cacheItems: { id: PlaygroundCacheMode; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'skip', label: 'Skip Cache' },
  { id: 'refresh', label: 'Refresh Cache' }
];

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

let Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 20px;
  align-items: start;

  @media (max-width: 1000px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

let Settings = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
`;

let Panes = styled.div<{ $compare: boolean }>`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: ${p => (p.$compare ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)')};
`;

let Pane = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;

  & + & {
    border-left: 1px solid ${theme.colors.gray400};
  }
`;

let PaneHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 38px;
  padding: 6px 12px;
  border-bottom: 1px solid ${theme.colors.gray300};
  background: ${theme.colors.background};
`;

let Notices = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 16px;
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
  let metadata = useMemo(() => toMetadata(settings.metadata), [settings.metadata]);
  let cache = access.caching ? settings.cache : 'default';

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
          metadata: Object.entries(log.metadata ?? {}).map(([key, value]) => ({ key, value })),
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
          metadata,
          cache,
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

  let viewCode = () => {
    let model = edited.model ?? gatewayDefaultModel;
    let draft = text.trim();
    let turns: PlaygroundTurn[] = [
      ...toTurns(threads[editedPane].messages),
      ...(draft ? [{ role: 'user' as const, text: draft, images }] : [])
    ];

    showPlaygroundCode({
      model,
      metadata,
      inferenceUrl: availability.inferenceUrl,
      body: buildChatBody({
        model,
        systemPrompt: settings.systemPrompt,
        turns: turns.length ? turns : [{ role: 'user', text: 'Hello!' }],
        params: edited.params
      })
    });
  };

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
                Choose {paneLabels[index]} in the settings.
              </Text>
            )}
            <Text size="1" color="gray600">
              {paneLabels[index]}
            </Text>
          </PaneHeader>
        )}

        <ChatMessages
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
                    ? 'Each message goes to both models with the same system prompt, metadata and history.'
                    : 'Requests go through your real routing, connections, guardrails and limits, and show up in Requests.'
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

  return (
    <>
      {(availability.blocker || sessionBlocked || notice) && (
        <Notices>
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
        </Notices>
      )}

      <Layout>
        <ChatFrame>
          <ChatHeaderBar>
            <ChatHeaderGroup>
              {settings.compare ? (
                <Text size="2" weight="strong">
                  Compare
                </Text>
              ) : settings.panes[0].model ? (
                <ModelChip
                  slug={settings.panes[0].model}
                  virtualModel={isVirtual(settings.panes[0].model)}
                  link={false}
                />
              ) : (
                <Text size="2" color="gray600">
                  No model selected
                </Text>
              )}
            </ChatHeaderGroup>

            <ChatHeaderGroup>
              <Button
                type="button"
                size="1"
                variant={settings.compare ? 'outline' : 'ghost'}
                iconLeft={<RiLayoutColumnLine />}
                disabled={isStreaming}
                onClick={toggleCompare}
              >
                {settings.compare ? 'Single Model' : 'Compare'}
              </Button>
              <Button
                type="button"
                size="1"
                variant="ghost"
                iconLeft={<RiDeleteBinLine />}
                disabled={isEmpty}
                onClick={clear}
              >
                Clear
              </Button>
            </ChatHeaderGroup>
          </ChatHeaderBar>

          <Panes $compare={settings.compare}>{activePanes.map(renderPane)}</Panes>

          <ChatComposer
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
        </ChatFrame>

        <Settings>
          {settings.compare && (
            <OptionToggle
              fullWidth
              ariaLabel="Model to configure"
              value={String(settings.activePane)}
              onChange={value => updateSettings({ activePane: value == '1' ? 1 : 0 })}
              items={paneLabels.map((label, index) => ({ id: String(index), label }))}
            />
          )}

          <Box title={settings.compare ? paneLabels[editedPane] : 'Model'}>
            <ModelPicker
              instanceId={instanceId}
              hideLabel
              value={edited.model}
              disabled={isStreaming}
              onChange={model => updatePane(editedPane, { model })}
            />
          </Box>

          <Box title="Parameters">
            <ParameterFields
              value={edited.params}
              capabilities={capabilities[editedPane]}
              onChange={params => updatePane(editedPane, { params })}
            />
          </Box>

          <Box
            title="System Prompt"
            description={settings.compare ? 'Shared by both models.' : undefined}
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
          </Box>

          <Box
            title="Metadata"
            description="Sent as the x-metorial-metadata header. Rules, limits and logs can use it."
          >
            <KeyValueInput
              label="Metadata"
              hideLabel
              keyPlaceholder="session_id"
              valuePlaceholder="value"
              value={settings.metadata}
              onChange={metadata => updateSettings({ metadata })}
            />
          </Box>

          {access.caching && (
            <Box title="Cache">
              <Select
                label="Cache"
                hideLabel
                value={settings.cache}
                items={cacheItems}
                onChange={value => updateSettings({ cache: value as PlaygroundCacheMode })}
              />
            </Box>
          )}

          <Flex direction="column" gap={6}>
            <Button
              type="button"
              variant="outline"
              iconLeft={<RiCodeSSlashLine />}
              disabled={!edited.model}
              onClick={viewCode}
            >
              View Code
            </Button>
            <Text size="1" color="gray600" align="center">
              Playground requests are billed like any other request.
            </Text>
          </Flex>
        </Settings>
      </Layout>

      <RequestPanel inferenceLogId={requestId} onClose={() => setRequestId(null)} />
    </>
  );
};
