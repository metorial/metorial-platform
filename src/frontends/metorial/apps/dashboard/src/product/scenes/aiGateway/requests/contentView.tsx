import { renderWithLoader } from '@metorial/data-hooks';
import { JsonViewer, type JsonValue } from '@metorial/json-viewer';
import { useAiGatewayInferenceLog } from '@metorial/state';
import { Button, Callout, Text, theme, useCopy } from '@metorial/ui';
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiFileCopyLine,
  RiFileTextLine,
  RiToolsLine
} from '@remixicon/react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { formatTokens } from '../common/format';
import { LabLogo } from '../common/logos';
import { labSlugFromModel } from '../common/modelChip';
import { MessageMarkdown } from '../playground/markdown';
import {
  AssistantAvatar,
  AssistantBody,
  AssistantContent,
  AssistantRow,
  Disclosure,
  prettyJson,
  Reasoning,
  ReasoningBlock,
  ReplyMetaRow,
  Thumbnail,
  Thumbnails,
  ToolCall,
  ToolCallArgs,
  ToolCallHeader,
  UserBubbleSurface,
  UserRow
} from '../playground/thread';
import {
  normalizeDialectContent,
  type GatewayContentMessage,
  type GatewayContentPart
} from './content';
import { buildGatewayCurl } from './curl';
import { Mono, RequestSection } from './parts';
import { servedModelSlug, type AiGatewayInferenceLog } from './summary';

let collapseAt = 1200;

let promptLabels: Record<string, string> = {
  system: 'System Prompt',
  developer: 'Developer Prompt'
};

let Thread = styled.div`
  display: flex;
  flex-direction: column;
  gap: 22px;
  min-width: 0;
`;

let Collapsible = styled.div<{ $collapsed: boolean }>`
  max-height: ${({ $collapsed }) => ($collapsed ? '220px' : 'none')};
  overflow: hidden;
  mask-image: ${({ $collapsed }) =>
    $collapsed ? 'linear-gradient(to bottom, black 70%, transparent)' : 'none'};
`;

let Blocks = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
`;

let ResponseTag = styled.span`
  font-weight: 600;
  color: ${theme.colors.blue900};
`;

let isText = (part: GatewayContentPart) => part.type == 'text';

let isBubblePart = (part: GatewayContentPart) => part.type == 'text' || part.type == 'image';

let toJsonText = (value: unknown) =>
  typeof value == 'string' ? prettyJson(value) : JSON.stringify(value ?? null, null, 2);

let messageText = (message: GatewayContentMessage) =>
  message.parts
    .filter(isText)
    .map(part => (part as { text: string }).text)
    .join('\n\n');

let Expandable = ({ long, children }: { long: boolean; children: React.ReactNode }) => {
  let [expanded, setExpanded] = useState(false);

  if (!long) return <>{children}</>;

  return (
    <>
      <Collapsible $collapsed={!expanded}>{children}</Collapsible>
      <div>
        <Button size="1" variant="ghost" onClick={() => setExpanded(value => !value)}>
          {expanded ? 'Show Less' : 'Show All'}
        </Button>
      </div>
    </>
  );
};

let ToolBlock = ({
  icon,
  title,
  body
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  body: string | null;
}) => (
  <ToolCall>
    <ToolCallHeader>
      {icon}
      {title}
    </ToolCallHeader>
    {body ? (
      <Expandable long={body.length > collapseAt}>
        <ToolCallArgs>{body}</ToolCallArgs>
      </Expandable>
    ) : null}
  </ToolCall>
);

let BlockPart = ({ part }: { part: GatewayContentPart }) => {
  if (part.type == 'tool_call') {
    return (
      <ToolBlock icon={<RiToolsLine />} title={part.name} body={toJsonText(part.input)} />
    );
  }

  if (part.type == 'tool_result') {
    return (
      <ToolBlock
        icon={<RiToolsLine />}
        title={
          <>
            {part.isError ? 'Tool Error' : 'Tool Result'}
            {part.id ? <Mono>{part.id}</Mono> : null}
          </>
        }
        body={toJsonText(part.output)}
      />
    );
  }

  if (part.type == 'file') {
    return <ToolBlock icon={<RiFileTextLine />} title={part.name ?? 'File'} body={null} />;
  }

  if (part.type == 'image') {
    return part.url && /^(https?:|data:image\/)/.test(part.url) ? (
      <Thumbnail src={part.url} alt="Image input" />
    ) : (
      <Text size="1" color="gray600">
        Image
      </Text>
    );
  }

  if (part.type == 'other') {
    return (
      <ToolBlock icon={<RiFileTextLine />} title={part.kind} body={toJsonText(part.value)} />
    );
  }

  return null;
};

let PromptMessage = ({ message }: { message: GatewayContentMessage }) => {
  let [open, setOpen] = useState(false);
  let text = messageText(message);

  return (
    <div>
      <Disclosure type="button" onClick={() => setOpen(value => !value)}>
        {open ? <RiArrowDownSLine /> : <RiArrowRightSLine />}
        {promptLabels[message.role] ?? message.role}
      </Disclosure>
      {open ? (
        <Reasoning>
          <Expandable long={text.length > collapseAt}>{text}</Expandable>
        </Reasoning>
      ) : null}
    </div>
  );
};

let UserMessage = ({ message }: { message: GatewayContentMessage }) => {
  let text = messageText(message);
  let images = message.parts.filter(part => part.type == 'image');
  let blocks = message.parts.filter(part => !isBubblePart(part));

  return (
    <>
      {images.length || text ? (
        <UserRow>
          {images.length ? (
            <Thumbnails>
              {images.map((part, index) => (
                <BlockPart key={index} part={part} />
              ))}
            </Thumbnails>
          ) : null}
          {text ? (
            <UserBubbleSurface>
              <Expandable long={text.length > collapseAt}>{text}</Expandable>
            </UserBubbleSurface>
          ) : null}
        </UserRow>
      ) : null}

      {blocks.length ? (
        <Blocks>
          {blocks.map((part, index) => (
            <BlockPart key={index} part={part} />
          ))}
        </Blocks>
      ) : null}
    </>
  );
};

let CopyText = ({ text }: { text: string }) => {
  let { copy } = useCopy(text);

  return (
    <Button size="1" variant="ghost" iconLeft={<RiFileCopyLine />} onClick={() => copy()}>
      Copy
    </Button>
  );
};

let AssistantMessage = ({
  message,
  avatar,
  footer
}: {
  message: GatewayContentMessage;
  avatar: React.ReactNode;
  footer?: React.ReactNode;
}) => (
  <AssistantRow>
    <AssistantAvatar>{avatar}</AssistantAvatar>
    <AssistantContent>
      <AssistantBody>
        {message.parts.map((part, index) =>
          part.type == 'text' ? (
            <MessageMarkdown key={index} text={part.text} />
          ) : part.type == 'reasoning' ? (
            <ReasoningBlock key={index} text={part.text} live={false} />
          ) : (
            <BlockPart key={index} part={part} />
          )
        )}
      </AssistantBody>
      {footer}
    </AssistantContent>
  </AssistantRow>
);

let ResponseFooter = ({
  log,
  message
}: {
  log: AiGatewayInferenceLog;
  message: GatewayContentMessage;
}) => {
  let text = messageText(message);

  return (
    <ReplyMetaRow>
      <ResponseTag>Response</ResponseTag>
      {log.finishReason ? (
        <span>
          Finished: <Mono>{log.finishReason}</Mono>
        </span>
      ) : null}
      {log.usage ? <span>{formatTokens(log.usage.output.total)} output tokens</span> : null}
      {text ? <CopyText text={text} /> : null}
    </ReplyMetaRow>
  );
};

let CopyCurl = ({ curl }: { curl: string }) => {
  let { copy } = useCopy(curl);

  return (
    <Button size="1" variant="outline" iconLeft={<RiFileCopyLine />} onClick={() => copy()}>
      Copy as cURL
    </Button>
  );
};

let RawBodies = ({ content }: { content: NonNullable<AiGatewayInferenceLog['content']> }) => (
  <Blocks>
    <Text size="2" color="gray600">
      The messages in this request couldn’t be read, so the stored bodies are shown instead.
    </Text>
    <JsonViewer value={content.request as JsonValue} />
    {content.response ? <JsonViewer value={content.response as JsonValue} /> : null}
  </Blocks>
);

let LoadedConversation = ({
  log,
  inferenceUrl,
  plain
}: {
  log: AiGatewayInferenceLog;
  inferenceUrl: string | null | undefined;
  plain: boolean;
}) => {
  let messages = useMemo(() => normalizeDialectContent(log.dialect, log.content), [log]);
  let lastResponse = messages.length - 1;
  while (lastResponse >= 0 && messages[lastResponse]?.origin != 'response') lastResponse--;
  let served = servedModelSlug(log);
  let avatar = <LabLogo lab={log.model?.labSlug ?? labSlugFromModel(served)} size={24} />;

  let curl = log.replayBody
    ? buildGatewayCurl({
        dialect: log.dialect,
        body: log.replayBody,
        inferenceUrl,
        metadata: log.metadata
      })
    : null;

  return (
    <RequestSection
      title="Conversation"
      plain={plain}
      aside={
        <>
          {messages.length ? (
            <span>
              {messages.length} {messages.length == 1 ? 'message' : 'messages'}
            </span>
          ) : null}
          {curl ? <CopyCurl curl={curl} /> : null}
        </>
      }
    >
      {!log.content ? (
        <Callout color="gray">
          The content of this request expired. Metadata is kept longer than prompts and
          responses.
        </Callout>
      ) : messages.length ? (
        <Thread>
          {messages.map((message, index) => {
            if (promptLabels[message.role]) {
              return <PromptMessage key={index} message={message} />;
            }

            if (message.role == 'assistant') {
              return (
                <AssistantMessage
                  key={index}
                  message={message}
                  avatar={avatar}
                  footer={
                    index == lastResponse ? (
                      <ResponseFooter log={log} message={message} />
                    ) : undefined
                  }
                />
              );
            }

            return <UserMessage key={index} message={message} />;
          })}
        </Thread>
      ) : (
        <RawBodies content={log.content} />
      )}
    </RequestSection>
  );
};

let ConversationLoader = ({
  instanceId,
  inferenceLogId,
  inferenceUrl,
  plain
}: {
  instanceId: string;
  inferenceLogId: string;
  inferenceUrl: string | null | undefined;
  plain: boolean;
}) => {
  let content = useAiGatewayInferenceLog(instanceId, inferenceLogId, { includeContent: true });

  return renderWithLoader({ content })(({ content }) => (
    <LoadedConversation log={content.data} inferenceUrl={inferenceUrl} plain={plain} />
  ));
};

export let RequestConversation = ({
  instanceId,
  log,
  inferenceUrl,
  settingsHref,
  canWrite,
  plain = false
}: {
  instanceId: string;
  log: AiGatewayInferenceLog;
  inferenceUrl: string | null | undefined;
  settingsHref: string;
  canWrite: boolean;
  plain?: boolean;
}) => {
  if (!log.hasContent) {
    return (
      <RequestSection title="Conversation" plain={plain}>
        <Callout
          color="gray"
          action={
            canWrite ? (
              <Link to={settingsHref}>
                <Button as="span" size="1" variant="outline">
                  Open Settings
                </Button>
              </Link>
            ) : undefined
          }
        >
          This request was logged without its prompt and response. Content logging was off, or
          the content has expired.
        </Callout>
      </RequestSection>
    );
  }

  return (
    <ConversationLoader
      instanceId={instanceId}
      inferenceLogId={log.id}
      inferenceUrl={inferenceUrl}
      plain={plain}
    />
  );
};
