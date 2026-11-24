import { renderWithLoader } from '@metorial/data-hooks';
import { JsonViewer, type JsonValue } from '@metorial/json-viewer';
import { Markdown } from '@metorial/markdown';
import { useAiGatewayInferenceLog } from '@metorial/state';
import {
  Badge,
  Button,
  Callout,
  Flex,
  OptionToggle,
  Text,
  theme,
  useCopy
} from '@metorial/ui';
import { RiFileCopyLine } from '@remixicon/react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { GatewayStack } from '../usage/card';
import {
  normalizeDialectContent,
  type GatewayContentMessage,
  type GatewayContentPart
} from './content';
import { buildGatewayCurl } from './curl';
import { Mono } from './parts';
import type { AiGatewayInferenceLog } from './summary';

let collapseAt = 1200;

let roleLabels: Record<string, string> = {
  system: 'System',
  developer: 'Developer',
  user: 'User',
  assistant: 'Assistant',
  tool: 'Tool'
};

let Message = styled.div<{ $response: boolean }>`
  border: 1px solid ${theme.colors.gray300};
  border-radius: 10px;
  background: ${({ $response }) => ($response ? theme.colors.gray100 : theme.colors.background)};
  overflow: hidden;
`;

let MessageHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid ${theme.colors.gray300};
`;

let MessageBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  min-width: 0;
  overflow-wrap: anywhere;
`;

let Collapsed = styled.div<{ $collapsed: boolean }>`
  max-height: ${({ $collapsed }) => ($collapsed ? '240px' : 'none')};
  overflow: hidden;
`;

let Reasoning = styled.div`
  padding: 8px 10px;
  border-left: 2px solid ${theme.colors.gray400};
  color: ${theme.colors.gray700};
  font-size: 13px;
  white-space: pre-wrap;
`;

let Block = styled.div`
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
  padding: 8px 10px;
  background: ${theme.colors.background};
  font-size: 13px;
`;

let Image = styled.img`
  max-width: 320px;
  max-height: 240px;
  border-radius: 6px;
  border: 1px solid ${theme.colors.gray300};
`;

let LongText = ({ children }: { children: string }) => {
  let long = children.length > collapseAt;
  let [expanded, setExpanded] = useState(false);

  return (
    <Flex direction="column" gap={6}>
      <Collapsed $collapsed={long && !expanded}>
        <Markdown>{children}</Markdown>
      </Collapsed>
      {long ? (
        <div>
          <Button size="1" variant="ghost" onClick={() => setExpanded(value => !value)}>
            {expanded ? 'Show Less' : 'Show All'}
          </Button>
        </div>
      ) : null}
    </Flex>
  );
};

let Part = ({ part }: { part: GatewayContentPart }) => {
  if (part.type == 'text') return <LongText>{part.text}</LongText>;
  if (part.type == 'reasoning') return <Reasoning>{part.text}</Reasoning>;

  if (part.type == 'image') {
    return part.url && /^(https?:|data:image\/)/.test(part.url) ? (
      <Image src={part.url} alt="Image input" />
    ) : (
      <Text size="1" color="gray600">
        Image
      </Text>
    );
  }

  if (part.type == 'file') {
    return (
      <Text size="1" color="gray600">
        File{part.name ? `: ${part.name}` : ''}
      </Text>
    );
  }

  if (part.type == 'tool_call') {
    return (
      <Block>
        <Flex align="center" gap={6} style={{ marginBottom: 6 }}>
          <Badge color="blue">Tool Call</Badge>
          <Mono>{part.name}</Mono>
        </Flex>
        <JsonViewer value={(part.input ?? null) as JsonValue} />
      </Block>
    );
  }

  if (part.type == 'tool_result') {
    return (
      <Block>
        <Flex align="center" gap={6} style={{ marginBottom: 6 }}>
          <Badge color={part.isError ? 'red' : 'gray'}>
            {part.isError ? 'Tool Error' : 'Tool Result'}
          </Badge>
          {part.id ? <Mono>{part.id}</Mono> : null}
        </Flex>
        {typeof part.output == 'string' ? (
          <LongText>{part.output}</LongText>
        ) : (
          <JsonViewer value={(part.output ?? null) as JsonValue} />
        )}
      </Block>
    );
  }

  return (
    <Block>
      <Badge color="gray">{part.kind}</Badge>
      <JsonViewer value={(part.value ?? null) as JsonValue} />
    </Block>
  );
};

let MessageCard = ({ message }: { message: GatewayContentMessage }) => (
  <Message $response={message.origin == 'response'}>
    <MessageHeader>
      <Text as="span" size="2" weight="strong">
        {roleLabels[message.role] ?? message.role}
      </Text>
      {message.origin == 'response' ? <Badge color="gray">Response</Badge> : null}
    </MessageHeader>
    <MessageBody>
      {message.parts.map((part, index) => (
        <Part key={index} part={part} />
      ))}
    </MessageBody>
  </Message>
);

let CopyCurl = ({ curl }: { curl: string }) => {
  let { copy } = useCopy(curl);

  return (
    <Button size="1" variant="outline" iconLeft={<RiFileCopyLine />} onClick={() => copy()}>
      Copy as cURL
    </Button>
  );
};

let LoadedContent = ({
  log,
  inferenceUrl
}: {
  log: AiGatewayInferenceLog;
  inferenceUrl: string | null | undefined;
}) => {
  let [view, setView] = useState<'messages' | 'raw'>('messages');
  let messages = useMemo(() => normalizeDialectContent(log.dialect, log.content), [log]);

  let curl = log.replayBody
    ? buildGatewayCurl({
        dialect: log.dialect,
        body: log.replayBody,
        inferenceUrl,
        metadata: log.metadata
      })
    : null;

  if (!log.content) {
    return (
      <Callout color="gray">
        The content of this request expired. Metadata is kept longer than prompts and
        responses.
      </Callout>
    );
  }

  return (
    <GatewayStack $gap={12}>
      <Flex align="center" justify="space-between" gap={12}>
        <OptionToggle
          size="1"
          ariaLabel="Content view"
          value={view}
          onChange={value => setView(value as 'messages' | 'raw')}
          items={[
            { id: 'messages', label: 'Messages' },
            { id: 'raw', label: 'Raw' }
          ]}
        />
        {curl ? <CopyCurl curl={curl} /> : null}
      </Flex>

      {view == 'raw' ? (
        <GatewayStack $gap={12}>
          <Text size="2" weight="strong">
            Request
          </Text>
          <JsonViewer value={log.content.request as JsonValue} />
          <Text size="2" weight="strong">
            Response
          </Text>
          {log.content.response ? (
            <JsonViewer value={log.content.response as JsonValue} />
          ) : (
            <Text size="2" color="gray600">
              No response was recorded.
            </Text>
          )}
        </GatewayStack>
      ) : messages.length ? (
        messages.map((message, index) => <MessageCard key={index} message={message} />)
      ) : (
        <Text size="2" color="gray600">
          No messages could be read from this request. Switch to Raw to see the stored body.
        </Text>
      )}
    </GatewayStack>
  );
};

let ContentLoader = ({
  instanceId,
  inferenceLogId,
  inferenceUrl
}: {
  instanceId: string;
  inferenceLogId: string;
  inferenceUrl: string | null | undefined;
}) => {
  let content = useAiGatewayInferenceLog(instanceId, inferenceLogId, { includeContent: true });

  return renderWithLoader({ content })(({ content }) => (
    <LoadedContent log={content.data} inferenceUrl={inferenceUrl} />
  ));
};

export let RequestContentTab = ({
  instanceId,
  log,
  inferenceUrl,
  settingsHref,
  canWrite
}: {
  instanceId: string;
  log: AiGatewayInferenceLog;
  inferenceUrl: string | null | undefined;
  settingsHref: string;
  canWrite: boolean;
}) => {
  if (!log.hasContent) {
    return (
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
    );
  }

  return (
    <ContentLoader
      instanceId={instanceId}
      inferenceLogId={log.id}
      inferenceUrl={inferenceUrl}
    />
  );
};
