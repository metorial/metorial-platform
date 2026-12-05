import { Button, Callout, Text, theme } from '@metorial/ui';
import {
  RiArrowDownLine,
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
  padding: 8px 20px 8px 20px;
  border-bottom: 1px solid ${theme.colors.gray300};
  background: ${theme.colors.background};
`;

export let ChatHeaderGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`;

export type ChatMessagesVariant = 'framed' | 'canvas';

let Scroll = styled.div<{ $variant: ChatMessagesVariant }>`
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  padding: ${p =>
    p.$variant == 'canvas' ? '8px calc(24px + var(--scroll-reserve, 0px)) 24px 24px' : '16px'};
  background: ${theme.colors.background};
`;

let Column = styled.div<{ $variant: ChatMessagesVariant }>`
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  gap: 22px;
  width: 100%;
  max-width: ${p => (p.$variant == 'canvas' ? '712px' : 'none')};
  margin: 0 auto;
`;

let JumpToLatest = styled.div`
  position: sticky;
  bottom: 4px;
  display: flex;
  justify-content: center;
  height: 0;
  overflow: visible;

  > * {
    transform: translateY(-100%);
    box-shadow: ${theme.shadows.small};
  }
`;

export let UserRow = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
`;

export let UserBubbleSurface = styled.div`
  max-width: 78%;
  padding: 9px 14px;
  border-radius: 16px;
  background: ${theme.colors.gray250};
  color: ${theme.colors.foreground};
  font-size: 14px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

export let Thumbnails = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  max-width: 78%;
`;

export let Thumbnail = styled.img`
  width: 64px;
  height: 64px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid ${theme.colors.gray400};
  background: ${theme.colors.background};
`;

export let AssistantRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
`;

export let AssistantAvatar = styled.div`
  flex: 0 0 auto;
  display: flex;
  padding-top: 1px;
`;

export let AssistantContent = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
`;

export let AssistantBody = styled.div`
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 14px;
  line-height: 1.6;
`;

let shimmer = keyframes`
  from { background-position: 100% 0; }
  to { background-position: -100% 0; }
`;

let Thinking = styled.div`
  padding: 2px 0;
  font-size: 14px;
  font-weight: 500;
  color: transparent;
  background: linear-gradient(
    90deg,
    ${theme.colors.gray550} 0%,
    ${theme.colors.gray550} 35%,
    ${theme.colors.gray900} 50%,
    ${theme.colors.gray550} 65%,
    ${theme.colors.gray550} 100%
  );
  background-size: 200% 100%;
  background-clip: text;
  -webkit-background-clip: text;
  animation: ${shimmer} 1.6s linear infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
    color: ${theme.colors.gray600};
  }
`;

export let Disclosure = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px 3px 8px;
  border: 1px solid ${theme.colors.gray350};
  border-radius: 999px;
  background: ${theme.colors.background};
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
    background: ${theme.colors.gray150};
  }
`;

export let Reasoning = styled.div`
  margin-top: 8px;
  padding: 2px 0 2px 12px;
  border-left: 2px solid ${theme.colors.gray350};
  color: ${theme.colors.gray700};
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

export let ToolCall = styled.div`
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
  background: ${theme.colors.gray100};
  overflow: hidden;
`;

export let ToolCallHeader = styled.div`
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

export let ToolCallArgs = styled.pre`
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
  gap: 2px 12px;
  min-height: 28px;
  font-size: 12px;
  color: ${theme.colors.gray600};
`;

export let prettyJson = (value: string) => {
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

export let ReasoningBlock = ({ text, live }: { text: string; live: boolean }) => {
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
  avatar,
  footer
}: {
  message: PlaygroundAssistantMessage;
  avatar?: React.ReactNode;
  footer?: React.ReactNode;
}) => {
  let streaming = message.status == 'streaming';
  let hasOutput = !!message.text || !!message.reasoning || message.toolCalls.length > 0;
  let waiting = message.status == 'pending' || (streaming && !hasOutput);

  return (
    <AssistantRow>
      {avatar && <AssistantAvatar>{avatar}</AssistantAvatar>}

      <AssistantContent>
        {waiting && <Thinking aria-label="Waiting for the model">Thinking…</Thinking>}

        {!waiting && hasOutput && (
          <AssistantBody>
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
          </AssistantBody>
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
      </AssistantContent>
    </AssistantRow>
  );
};

export let ChatMessages = ({
  messages,
  empty,
  renderReply,
  renderUser,
  variant = 'framed'
}: {
  messages: PlaygroundMessage[];
  empty?: React.ReactNode;
  renderReply: (message: PlaygroundAssistantMessage, index: number) => React.ReactNode;
  renderUser?: (message: PlaygroundUserMessage) => React.ReactNode;
  variant?: ChatMessagesVariant;
}) => {
  let ref = useRef<HTMLDivElement | null>(null);
  let stick = useRef(true);
  let [away, setAway] = useState(false);

  useLayoutEffect(() => {
    let element = ref.current;
    if (element && stick.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  let jumpToLatest = () => {
    let element = ref.current;
    if (!element) return;

    stick.current = true;
    setAway(false);
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  };

  return (
    <Scroll
      ref={ref}
      $variant={variant}
      onScroll={event => {
        let element = event.currentTarget;
        stick.current =
          element.scrollHeight - element.scrollTop - element.clientHeight < stickToBottomPx;
        setAway(!stick.current);
      }}
    >
      <Column $variant={variant}>
        {messages.length == 0
          ? empty
          : messages.map((message, index) => (
              <React.Fragment key={message.id}>
                {message.role == 'user'
                  ? (renderUser?.(message) ?? <UserBubble message={message} />)
                  : renderReply(message, index)}
              </React.Fragment>
            ))}
      </Column>

      {away && messages.length > 0 && (
        <JumpToLatest>
          <Button
            type="button"
            size="1"
            variant="outline"
            iconLeft={<RiArrowDownLine />}
            onClick={jumpToLatest}
          >
            Jump to Latest
          </Button>
        </JumpToLatest>
      )}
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
  margin-bottom: 10px;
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
  font-size: 18px;
  letter-spacing: -0.01em;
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
  margin-top: 22px;
`;

let Suggestion = styled.button`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid ${theme.colors.gray350};
  border-radius: 12px;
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
    border-color: ${theme.colors.gray450};
    background: ${theme.colors.gray100};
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
