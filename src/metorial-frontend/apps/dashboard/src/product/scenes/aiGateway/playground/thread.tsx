import { Callout, Text, theme } from '@metorial/ui';
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiBrainLine,
  RiToolsLine
} from '@remixicon/react';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { MessageMarkdown } from './markdown';
import type {
  PlaygroundAssistantMessage,
  PlaygroundMessage,
  PlaygroundUserMessage
} from './messages';

let stickToBottomPx = 80;

export let ChatFrame = styled.div<{ $height?: string }>`
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: ${p => p.$height ?? 'min(720px, calc(100vh - 240px))'};
  min-height: 460px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.background};
  overflow: hidden;
`;

export let ChatHeaderBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 46px;
  padding: 8px 10px 8px 12px;
  border-bottom: 1px solid ${theme.colors.gray400};
  background: ${theme.colors.background};
`;

export let ChatHeaderGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`;

let Scroll = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: ${theme.colors.gray100};
`;

let UserRow = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
`;

let UserBubbleSurface = styled.div`
  max-width: 78%;
  padding: 10px 13px;
  border-radius: 12px;
  background: ${theme.colors.gray900};
  color: ${theme.colors.white900};
  font-size: 14px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

let Thumbnails = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  max-width: 78%;
`;

let Thumbnail = styled.img`
  width: 64px;
  height: 64px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid ${theme.colors.gray400};
  background: ${theme.colors.background};
`;

let AssistantRow = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
`;

let AssistantBubbleSurface = styled.div`
  max-width: 88%;
  min-width: 0;
  padding: 10px 13px;
  border-radius: 12px;
  border: 1px solid ${theme.colors.gray400};
  background: ${theme.colors.background};
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

let bounce = keyframes`
  0%, 80%, 100% { opacity: 0.3; transform: translateY(0); }
  40% { opacity: 1; transform: translateY(-3px); }
`;

let Typing = styled.div`
  display: inline-flex;
  gap: 4px;
  padding: 13px 14px;
  border-radius: 12px;
  border: 1px solid ${theme.colors.gray400};
  background: ${theme.colors.background};

  span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${theme.colors.gray550};
    animation: ${bounce} 1s infinite ease-in-out;
  }

  span:nth-child(2) {
    animation-delay: 0.15s;
  }

  span:nth-child(3) {
    animation-delay: 0.3s;
  }
`;

let Disclosure = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: none;
  background: none;
  color: ${theme.colors.gray650};
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;

  svg {
    width: 14px;
    height: 14px;
  }

  &:hover {
    color: ${theme.colors.gray900};
  }
`;

let Reasoning = styled.div`
  padding: 8px 10px;
  border-left: 2px solid ${theme.colors.gray400};
  color: ${theme.colors.gray700};
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

let ToolCall = styled.div`
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
  background: ${theme.colors.gray100};
  overflow: hidden;
`;

let ToolCallHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 500;
  color: ${theme.colors.gray800};

  svg {
    width: 14px;
    height: 14px;
    color: ${theme.colors.gray600};
  }
`;

let ToolCallArgs = styled.pre`
  margin: 0;
  padding: 8px 10px;
  border-top: 1px solid ${theme.colors.gray300};
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

export let ReplyMetaRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  padding-left: 2px;
  font-size: 12px;
  color: ${theme.colors.gray600};
`;

let prettyJson = (value: string) => {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
};

export let UserBubble = ({ message }: { message: PlaygroundUserMessage }) => (
  <UserRow>
    {message.images.length > 0 && (
      <Thumbnails>
        {message.images.map(image => (
          <Thumbnail key={image.id} src={image.dataUrl} alt={image.name} />
        ))}
      </Thumbnails>
    )}
    {message.text && <UserBubbleSurface>{message.text}</UserBubbleSurface>}
  </UserRow>
);

let ReasoningBlock = ({ text, live }: { text: string; live: boolean }) => {
  let [open, setOpen] = useState(live);

  useEffect(() => {
    if (!live) setOpen(false);
  }, [live]);

  return (
    <div>
      <Disclosure type="button" onClick={() => setOpen(value => !value)}>
        {open ? <RiArrowDownSLine /> : <RiArrowRightSLine />}
        <RiBrainLine />
        {live ? 'Reasoning…' : 'Reasoning'}
      </Disclosure>
      {open && <Reasoning>{text}</Reasoning>}
    </div>
  );
};

export let AssistantReply = ({
  message,
  footer
}: {
  message: PlaygroundAssistantMessage;
  footer?: React.ReactNode;
}) => {
  let streaming = message.status == 'streaming';
  let hasOutput = !!message.text || !!message.reasoning || message.toolCalls.length > 0;

  if (message.status == 'pending' || (streaming && !hasOutput)) {
    return (
      <AssistantRow>
        <Typing aria-label="Waiting for the model">
          <span />
          <span />
          <span />
        </Typing>
      </AssistantRow>
    );
  }

  return (
    <AssistantRow>
      {hasOutput && (
        <AssistantBubbleSurface>
          {message.reasoning && (
            <ReasoningBlock text={message.reasoning} live={streaming && !message.text} />
          )}

          {message.text && <MessageMarkdown text={message.text} streaming={streaming} />}

          {message.toolCalls.map(call => (
            <ToolCall key={call.index}>
              <ToolCallHeader>
                <RiToolsLine />
                {call.name || 'Tool call'}
              </ToolCallHeader>
              {call.arguments && <ToolCallArgs>{prettyJson(call.arguments)}</ToolCallArgs>}
            </ToolCall>
          ))}
        </AssistantBubbleSurface>
      )}

      {message.status == 'error' && message.error && (
        <Callout
          color={
            message.error.kind == 'limit' || message.error.kind == 'guardrail'
              ? 'orange'
              : 'red'
          }
        >
          <strong>{message.error.title}.</strong> {message.error.message}
          {message.error.code &&
            message.error.kind != 'limit' &&
            message.error.kind != 'guardrail' && <> ({message.error.code})</>}
        </Callout>
      )}

      {message.status == 'cancelled' && (
        <Text size="1" color="gray600">
          Stopped.
        </Text>
      )}

      {footer}
    </AssistantRow>
  );
};

export let ChatMessages = ({
  messages,
  empty,
  renderReply,
  renderUser
}: {
  messages: PlaygroundMessage[];
  empty?: React.ReactNode;
  renderReply: (message: PlaygroundAssistantMessage, index: number) => React.ReactNode;
  renderUser?: (message: PlaygroundUserMessage) => React.ReactNode;
}) => {
  let ref = useRef<HTMLDivElement | null>(null);
  let stick = useRef(true);

  useLayoutEffect(() => {
    let element = ref.current;
    if (element && stick.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  return (
    <Scroll
      ref={ref}
      onScroll={event => {
        let element = event.currentTarget;
        stick.current =
          element.scrollHeight - element.scrollTop - element.clientHeight < stickToBottomPx;
      }}
    >
      {messages.length == 0
        ? empty
        : messages.map((message, index) => (
            <React.Fragment key={message.id}>
              {message.role == 'user'
                ? (renderUser?.(message) ?? <UserBubble message={message} />)
                : renderReply(message, index)}
            </React.Fragment>
          ))}
    </Scroll>
  );
};

let EmptyWrapper = styled.div`
  margin: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 4px;
  padding: 20px;
  max-width: 560px;
  width: 100%;
`;

let EmptyIcon = styled.div`
  width: 44px;
  height: 44px;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  border: 1px solid ${theme.colors.gray400};
  background: ${theme.colors.background};
  box-shadow: ${theme.shadows.small};
  color: ${theme.colors.gray700};

  svg {
    width: 20px;
    height: 20px;
  }
`;

let EmptyTitle = styled.div`
  font-size: 15px;
  font-weight: 600;
  color: ${theme.colors.gray900};
`;

let EmptyDescription = styled.div`
  max-width: 420px;
  font-size: 13px;
  line-height: 1.5;
  color: ${theme.colors.gray650};
`;

let Suggestions = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  width: 100%;
  margin-top: 16px;
`;

let Suggestion = styled.button`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.background};
  color: ${theme.colors.gray800};
  font: inherit;
  font-size: 13px;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;

  svg {
    flex-shrink: 0;
    width: 15px;
    height: 15px;
    margin-top: 2px;
    color: ${theme.colors.gray600};
  }

  span {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &:hover:not(:disabled) {
    border-color: ${theme.colors.gray550};
    background: ${theme.colors.gray150};
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
`;

export type ChatSuggestion = { id: string; text: string; icon: React.ReactNode };

export let ChatEmptyState = ({
  icon,
  title,
  description,
  suggestions,
  onSuggestion,
  disabled
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  suggestions?: ChatSuggestion[];
  onSuggestion?: (suggestion: ChatSuggestion) => void;
  disabled?: boolean;
}) => (
  <EmptyWrapper>
    <EmptyIcon>{icon}</EmptyIcon>
    <EmptyTitle>{title}</EmptyTitle>
    {description && <EmptyDescription>{description}</EmptyDescription>}

    {suggestions && suggestions.length > 0 && (
      <Suggestions>
        {suggestions.map(suggestion => (
          <Suggestion
            key={suggestion.id}
            type="button"
            disabled={disabled}
            onClick={() => onSuggestion?.(suggestion)}
          >
            {suggestion.icon}
            <span>{suggestion.text}</span>
          </Suggestion>
        ))}
      </Suggestions>
    )}
  </EmptyWrapper>
);
