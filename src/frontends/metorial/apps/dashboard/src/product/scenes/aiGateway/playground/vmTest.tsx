import {
  useAiGatewayInferenceLog,
  useAiGatewayVirtualModelVersions,
  useTestAiGatewayVirtualModel
} from '@metorial/state';
import {
  Button,
  Callout,
  Checkbox,
  Combobox,
  Flex,
  FloatingPopover,
  FloatingPopoverBody,
  Select,
  Switch,
  Text
} from '@metorial/ui';
import {
  RiChat1Line,
  RiDeleteBinLine,
  RiEqualizerLine,
  RiGitMergeLine,
  RiImageLine,
  RiToolsLine
} from '@remixicon/react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { useGatewayAccess } from '../common/access';
import { GatewayNotExposedCallout } from '../common/endpointCopy';
import { useGatewayLinks, useOpenRequest, useRequestPanelParam } from '../common/links';
import { ModelChip } from '../common/modelChip';
import { RequestPanel } from '../requests/requestPanel';
import { RouteTrace } from '../requests/routeTrace';
import type { DefinitionInput, VirtualModel } from '../virtualModels/definition';
import { toDefinitionInput, toDraft } from '../virtualModels/definition';
import { useVirtualModelDraft } from '../virtualModels/draft';
import { PlaygroundBlockerCallout, usePlaygroundAvailability } from './availability';
import { ChatComposer } from './composer';
import { createAssistantMessage, createUserMessage, fromTurns, toTurns } from './messages';
import { fromReplayBody } from './replay';
import { ReplyMeta } from './replyMeta';
import { buildChatBody, type PlaygroundImage } from './request';
import { usePlaygroundSession } from './session';
import type { PlaygroundSessionParams } from './sessionKey';
import { TestRouteCard } from './testRouteCard';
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
import {
  getSignalChoices,
  sampleImageDataUrl,
  stubTool,
  toForcedSignals,
  type VirtualModelTestResult
} from './vmTestHelpers';

type RoutedReply = {
  result: VirtualModelTestResult;
  definition: DefinitionInput;
  versionLabel: string;
};

let defaultSessionKey = 'session_id';

let suggestions: (ChatSuggestion & { images?: boolean; tools?: boolean })[] = [
  { id: 'thanks', text: 'thanks!', icon: <RiChat1Line /> },
  {
    id: 'tools',
    text: 'Fix the failing test in billing_test.go — it expects 3 invoices but gets 2.',
    icon: <RiToolsLine />,
    tools: true
  },
  {
    id: 'design',
    text: 'Design a sharding strategy for a multi-tenant Postgres ledger with cross-shard transfers. Compare two approaches.',
    icon: <RiChat1Line />
  },
  { id: 'chart', text: 'What does this chart show?', icon: <RiImageLine />, images: true }
];

let sampleImage: PlaygroundImage = {
  id: 'img_sample',
  name: 'chart.png',
  mediaType: 'image/png',
  dataUrl: sampleImageDataUrl
};

let Root = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
`;

let Frame = styled(ChatFrame)`
  flex: 1;
  height: auto;
  min-height: 0;
  border: none;
  border-radius: 0;
`;

let Notices = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 16px 0;
`;

let OptionsBody = styled(FloatingPopoverBody)`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

export let VirtualModelTestScene = ({
  instanceId,
  virtualModel
}: {
  instanceId: string;
  virtualModel: VirtualModel;
}) => {
  let access = useGatewayAccess();
  let availability = usePlaygroundAvailability();
  let links = useGatewayLinks();
  let draft = useVirtualModelDraft(instanceId, virtualModel);
  let test = useTestAiGatewayVirtualModel();

  let [searchParams, setSearchParams] = useSearchParams();
  let fromParam = searchParams.get('from');

  let liveVersion = draft.liveVersion;
  let [selectedVersion, setSelectedVersion] = useState<string>(
    draft.isDirty ? 'draft' : (liveVersion?.id ?? 'draft')
  );
  let [forced, setForced] = useState<Record<string, string>>({});
  let [hasImage, setHasImage] = useState(false);
  let [hasTools, setHasTools] = useState(false);
  let [sessionId, setSessionId] = useState('');
  let [generate, setGenerate] = useState(false);
  let [text, setText] = useState('');
  let [routes, setRoutes] = useState<Record<string, RoutedReply>>({});
  let [notice, setNotice] = useState<string | null>(null);

  let thread = useChatThread();
  let [requestId, setRequestId] = useRequestPanelParam();
  let openRequest = useOpenRequest({ hostsPanel: true });

  let versions = useAiGatewayVirtualModelVersions(instanceId, virtualModel.id, {
    order: 'desc',
    limit: 50
  });

  let pastVersion =
    selectedVersion != 'draft' && selectedVersion != liveVersion?.id
      ? versions.data?.items.find(item => item.id == selectedVersion)
      : undefined;

  let activeVersion: 'draft' | 'live' | 'past' =
    selectedVersion == 'draft' && draft.isDirty ? 'draft' : pastVersion ? 'past' : 'live';
  let usesDefinition = activeVersion != 'live';
  let definition = useMemo(
    () =>
      activeVersion == 'draft'
        ? draft.definitionInput
        : pastVersion
          ? toDefinitionInput(toDraft(pastVersion.definition))
          : draft.liveInput,
    [activeVersion, draft.definitionInput, draft.liveInput, pastVersion]
  );
  let versionLabel =
    activeVersion == 'draft' ? 'Draft' : `v${(pastVersion ?? liveVersion)?.number ?? '?'}`;

  let versionItems = [
    ...(draft.isDirty
      ? [{ id: 'draft', label: 'Draft', description: 'Unsaved changes from the canvas' }]
      : []),
    ...(versions.data?.items ?? []).map(item => ({
      id: item.id,
      label: `v${item.number}`,
      description: item.id == liveVersion?.id ? 'Live' : formatRelativeTime(item.createdAt)
    }))
  ];

  let signals = definition.decision ? Object.entries(definition.signals ?? {}) : [];
  let forcedSignals = useMemo(
    () => (definition.decision ? toForcedSignals(definition.signals, forced) : undefined),
    [definition, forced]
  );

  let metadataKey = definition.stickiness?.metadataKey ?? defaultSessionKey;
  let metadata = useMemo(
    () => (sessionId.trim() ? { [metadataKey]: sessionId.trim() } : undefined),
    [metadataKey, sessionId]
  );

  let sessionParams = useMemo<PlaygroundSessionParams>(
    () => ({
      virtualModelId: virtualModel.id,
      ...(usesDefinition
        ? { draftDefinition: definition as PlaygroundSessionParams['draftDefinition'] }
        : liveVersion
          ? { versionId: liveVersion.id }
          : {}),
      ...(forcedSignals ? { forcedSignals } : {}),
      ...(metadata ? { metadata } : {})
    }),
    [virtualModel.id, usesDefinition, definition, liveVersion?.id, forcedSignals, metadata]
  );

  let session = usePlaygroundSession(instanceId, sessionParams);

  useEffect(() => {
    if (!draft.isDirty && selectedVersion == 'draft' && liveVersion)
      setSelectedVersion(liveVersion.id);
  }, [draft.isDirty]);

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

      if (conversation) {
        let turns = conversation.turns;
        let last = turns[turns.length - 1];
        let history = last?.role == 'user' ? turns.slice(0, -1) : turns;

        thread.stop();
        thread.setMessages(fromTurns(history, virtualModel.slug));
        setRoutes({});
        setText(last?.role == 'user' ? last.text : '');
        setHasImage(turns.some(turn => turn.role == 'user' && !!turn.images?.length));
        let logSession = log.metadata?.[metadataKey];
        if (logSession) setSessionId(logSession);
        setNotice(null);
      } else {
        setNotice(
          "This request was logged without its content, so it can't be opened in the Test tab."
        );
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
  let blocked = !!availability.blocker || (generate && sessionBlocked) || !liveVersion;
  let isBusy = thread.isStreaming || test.isLoading;

  let routeOnly = async (message: string, images: PlaygroundImage[], tools: boolean) => {
    let user = createUserMessage(message, images);
    let reply = createAssistantMessage(virtualModel.slug);
    let turns = toTurns([...thread.messages, user]);
    let routedDefinition = definition;
    let routedVersion = versionLabel;

    thread.setMessages(current => [...current, user, reply]);

    let [result, error] = await test.mutate({
      instanceId,
      virtualModelId: virtualModel.id,
      ...(usesDefinition
        ? {
            definition: routedDefinition as NonNullable<
              Parameters<typeof test.mutate>[0]['definition']
            >
          }
        : {}),
      dialect: 'openai_chat',
      request: buildChatBody({
        model: virtualModel.slug,
        turns,
        tools: tools ? [stubTool] : undefined,
        stream: false
      }),
      metadata,
      forcedSignals
    });

    if (result) {
      setRoutes(current => ({
        ...current,
        [reply.id]: { result, definition: routedDefinition, versionLabel: routedVersion }
      }));
    }

    thread.setMessages(current =>
      current.map(entry =>
        entry.id == reply.id && entry.role == 'assistant'
          ? result
            ? { ...entry, status: 'done' }
            : {
                ...entry,
                status: 'error',
                error: {
                  kind: 'request',
                  status: typeof error?.data?.status == 'number' ? error.data.status : null,
                  code: typeof error?.data?.code == 'string' ? error.data.code : null,
                  title: 'Test Failed',
                  message: error?.data?.message ?? 'The route could not be evaluated.'
                }
              }
          : entry
      )
    );
  };

  let send = (override?: { text: string; images?: boolean; tools?: boolean }) => {
    let message = (override?.text ?? text).trim();
    if (!message || blocked || isBusy) return;

    let withImage = override?.images ?? hasImage;
    let withTools = override?.tools ?? hasTools;
    if (override) {
      setHasImage(withImage);
      setHasTools(withTools);
    }

    let images = withImage ? [sampleImage] : [];

    if (generate) {
      thread.send(
        { text: message, images },
        {
          model: virtualModel.slug,
          tools: withTools ? [stubTool] : undefined,
          metadata,
          getSession: session.getSession
        }
      );
    } else {
      routeOnly(message, images, withTools);
    }

    setText('');
  };

  let clear = () => {
    thread.clear();
    setRoutes({});
    setNotice(null);
  };

  let lastReplyId = [...thread.messages]
    .reverse()
    .find(message => message.role == 'assistant')?.id;

  let options = (
    <OptionsBody>
      <Combobox
        label="Version"
        size="2"
        items={versionItems}
        value={activeVersion == 'draft' ? 'draft' : (pastVersion ?? liveVersion)?.id}
        valueLabel={versionLabel}
        onChange={value => value && setSelectedVersion(value)}
      />

      {signals.length > 0 && definition.decision && (
        <Flex direction="column" gap={10}>
          {signals.map(([name, signal]) => (
            <Select
              key={name}
              label={`Signal: ${name}`}
              size="2"
              value={forced[name] || 'auto'}
              onChange={value =>
                setForced(current => ({ ...current, [name]: value == 'auto' ? '' : value }))
              }
              items={[
                { id: 'auto', label: `Decided by ${definition.decision!.model}` },
                ...getSignalChoices(signal).map(choice => ({ id: choice, label: choice }))
              ]}
            />
          ))}
        </Flex>
      )}

      <Flex gap={14} wrap="wrap">
        <Checkbox
          label="Has Image"
          checked={hasImage}
          onCheckedChange={value => setHasImage(!!value)}
        />
        <Checkbox
          label="Has Tools"
          checked={hasTools}
          onCheckedChange={value => setHasTools(!!value)}
        />
      </Flex>

      {/* <Input
        label="Session ID"
        description={`Sent as metadata.${metadataKey}.`}
        size="2"
        value={sessionId}
        placeholder="sess_123"
        onChange={event => setSessionId(event.target.value)}
      /> */}

      <div>
        <Switch
          label="Generate Response"
          checked={generate}
          disabled={isBusy}
          onCheckedChange={value => setGenerate(!!value)}
        />
        <Text size="1" color="gray600" style={{ marginTop: 6 }}>
          {generate
            ? 'Calls the routed model through the gateway. Billed like any request.'
            : "Routing only. The model isn't called; only the decision model is billed when rules read signals."}
        </Text>
      </div>
    </OptionsBody>
  );

  return (
    <Root>
      {(availability.blocker || (generate && sessionBlocked) || !liveVersion || notice) && (
        <Notices>
          {!liveVersion ? (
            <Callout color="gray">
              This virtual model has no saved version yet. Save the definition to test it.
            </Callout>
          ) : availability.blocker ? (
            <PlaygroundBlockerCallout
              blocker={availability.blocker}
              instanceId={instanceId}
              canWrite={access.canWrite}
            />
          ) : generate && session.failure?.status == 412 ? (
            <GatewayNotExposedCallout />
          ) : generate && session.failure?.status == 403 ? (
            <PlaygroundBlockerCallout
              blocker="no_write"
              instanceId={instanceId}
              canWrite={false}
            />
          ) : null}

          {notice && <Callout color="gray">{notice}</Callout>}
        </Notices>
      )}

      <Frame>
        <ChatHeaderBar>
          <ChatHeaderGroup>
            <ModelChip slug={virtualModel.slug} virtualModel link={false} />
          </ChatHeaderGroup>

          <ChatHeaderGroup>
            <FloatingPopover
              align="end"
              width={340}
              title="Test Options"
              description="Choose what to test and how the request looks."
              trigger={
                <Button
                  type="button"
                  size="1"
                  variant="outline"
                  iconLeft={<RiEqualizerLine />}
                >
                  Options
                </Button>
              }
            >
              {options}
            </FloatingPopover>
            <Button
              type="button"
              size="1"
              variant="ghost"
              iconLeft={<RiDeleteBinLine />}
              disabled={!thread.messages.length}
              onClick={clear}
            >
              Clear
            </Button>
          </ChatHeaderGroup>
        </ChatHeaderBar>

        <ChatMessages
          messages={thread.messages}
          empty={
            <ChatEmptyState
              icon={<RiGitMergeLine />}
              title={`Chat with ${virtualModel.slug}`}
              description="Every reply shows which rule and model handled it, so you can check your routing before apps depend on it."
              suggestions={suggestions}
              disabled={blocked}
              onSuggestion={suggestion => {
                let preset = suggestions.find(entry => entry.id == suggestion.id);
                send({
                  text: suggestion.text,
                  images: !!preset?.images,
                  tools: !!preset?.tools
                });
              }}
            />
          }
          renderReply={message => {
            let routed = routes[message.id];

            if (routed) {
              return (
                <TestRouteCard
                  result={routed.result}
                  definition={routed.definition}
                  versionLabel={routed.versionLabel}
                  defaultOpen={message.id == lastReplyId}
                />
              );
            }

            return (
              <AssistantReply
                message={message}
                footer={
                  <ReplyMeta
                    instanceId={instanceId}
                    message={message}
                    canReadLogs={access.canReadLogs}
                    onViewRequest={openRequest}
                    renderLog={log => <RouteTrace log={log} />}
                  />
                }
              />
            );
          }}
        />

        <ChatComposer
          value={text}
          onChange={setText}
          onSend={() => send()}
          onStop={thread.stop}
          isStreaming={thread.isStreaming && !test.isLoading}
          disabled={blocked || test.isLoading}
          placeholder={`Send a message to ${virtualModel.slug}…`}
        />
      </Frame>
      <RequestPanel inferenceLogId={requestId} onClose={() => setRequestId(null)} />
    </Root>
  );
};
