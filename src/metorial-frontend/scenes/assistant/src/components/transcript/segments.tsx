import { Button, theme } from '@metorial/ui';
import {
  RiArrowDownLine,
  RiChatOffLine,
  RiContractUpDownLine,
  RiErrorWarningLine,
  RiQuestionAnswerLine,
  RiQuestionLine,
  RiShareForwardLine,
  RiShieldCheckLine
} from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { AgentOrb } from '../agentOrb';
import { Shimmer, shadowSmall, Spinner } from '../primitives';
import type { StateItemOf, ToolCall } from './grouping';
import { type Segment, type Verbosity } from './grouping';
import { Markdown } from './markdown';
import { GroupView } from './steps';
import { useTranscriptContext } from './context';

let WaitingRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  font-size: 13px;
  color: ${theme.colors.gray700};

  svg {
    color: ${theme.colors.gray600};
    width: 15px;
    height: 15px;
    flex: none;
  }

  svg:last-child {
    width: 13px;
    height: 13px;
  }
`;

let Record = styled.div<{ $dismissed?: boolean }>`
  border: 1px solid ${theme.colors.gray350};
  border-radius: 12px;
  overflow: hidden;
`;

let RecordHead = styled.div<{ $dismissed?: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  font-size: 12.5px;
  color: ${p => (p.$dismissed ? theme.colors.gray600 : theme.colors.gray650)};
  background: ${theme.colors.gray100};
  border-bottom: 1px solid ${theme.colors.gray300};

  svg {
    width: 14px;
    height: 14px;
    flex: none;
  }
`;

let RecordRow = styled.div`
  padding: 9px 12px;
  display: grid;
  gap: 2px;

  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let RecordQuestion = styled.div<{ $dismissed?: boolean }>`
  font-size: 12.5px;
  color: ${p => (p.$dismissed ? theme.colors.gray600 : theme.colors.gray650)};
`;

let RecordAnswer = styled.div<{ $skipped?: boolean }>`
  font-size: 13.5px;
  color: ${p => (p.$skipped ? theme.colors.gray600 : theme.colors.foreground)};
  font-weight: ${p => (p.$skipped ? 400 : 500)};
  font-style: ${p => (p.$skipped ? 'italic' : 'normal')};
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

let AnswerChip = styled.span`
  font-weight: 500;
  font-size: 12.5px;
  padding: 2px 8px;
  border-radius: 99px;
  background: ${theme.colors.gray250};
`;

let WaitingDetail = styled.span`
  color: ${theme.colors.gray600};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;

let ApprovalSegment = ({ call }: { call: ToolCall }) => (
  <WaitingRow>
    <RiShieldCheckLine />
    <Shimmer>Waiting for your approval</Shimmer>
    {call.approval?.title && <WaitingDetail>· {call.approval.title}</WaitingDetail>}
    <RiArrowDownLine />
  </WaitingRow>
);

let QuestionSegment = ({ item }: { item: StateItemOf<'question'> }) => {
  if (item.status == 'waiting_for_user') {
    return (
      <WaitingRow>
        <RiQuestionLine />
        <Shimmer>Waiting for your answer</Shimmer>
        <RiArrowDownLine />
      </WaitingRow>
    );
  }

  let count = item.questions.length;

  if (item.dismissed || item.status == 'cancelled') {
    return (
      <Record>
        <RecordHead $dismissed>
          <RiChatOffLine />
          {count > 1 ? `Dismissed ${count} questions` : 'Question dismissed'}
          {item.dismissed && ' · you sent a message instead'}
        </RecordHead>
        {item.questions.map(question => (
          <RecordRow key={question.id}>
            <RecordQuestion $dismissed>{question.title}</RecordQuestion>
          </RecordRow>
        ))}
      </Record>
    );
  }

  return (
    <Record>
      <RecordHead>
        <RiQuestionAnswerLine />
        {count > 1 ? `Answered ${count} questions` : 'Answered a question'}
      </RecordHead>
      {item.questions.map(question => {
        let answer = item.answers?.[question.id];

        if (!answer || 'skipped' in answer) {
          return (
            <RecordRow key={question.id}>
              <RecordQuestion>{question.title}</RecordQuestion>
              <RecordAnswer $skipped>Skipped</RecordAnswer>
            </RecordRow>
          );
        }

        let labels = answer.optionIds
          .map(id => question.options?.find(option => option.id == id)?.label)
          .filter((label): label is string => !!label);
        if (answer.other?.trim()) labels.push(answer.other.trim());

        return (
          <RecordRow key={question.id}>
            <RecordQuestion>{question.title}</RecordQuestion>
            <RecordAnswer>
              {question.multiSelect || labels.length > 1
                ? labels.map(label => <AnswerChip key={label}>{label}</AnswerChip>)
                : labels[0]}
            </RecordAnswer>
          </RecordRow>
        );
      })}
    </Record>
  );
};

let Handoff = styled.div`
  border: 1px solid ${theme.colors.gray350};
  border-radius: 12px;
  padding: 12px 12px 12px 14px;
  display: flex;
  gap: 12px;
  align-items: center;
  box-shadow: ${shadowSmall};
`;

let HandoffIcon = styled.div`
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: ${theme.colors.gray250};
  display: grid;
  place-items: center;
  color: ${theme.colors.gray800};
  flex: none;

  svg {
    width: 16px;
    height: 16px;
  }
`;

let HandoffMain = styled.div`
  min-width: 0;
  flex: 1;
`;

let HandoffKicker = styled.div`
  font-size: 11.5px;
  color: ${theme.colors.gray600};
  display: flex;
  align-items: center;
  gap: 5px;

  strong {
    color: ${theme.colors.gray800};
    font-weight: 500;
  }
`;

let HandoffTitle = styled.div`
  font-weight: 600;
  font-size: 13.5px;
  margin-top: 1px;
`;

let HandoffDescription = styled.div`
  font-size: 12.5px;
  color: ${theme.colors.gray650};
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

let HandoffError = styled(HandoffDescription)`
  color: ${theme.colors.red900};
`;

let HandoffSegment = ({ item }: { item: StateItemOf<'agent_handoff'> }) => {
  let context = useTranscriptContext();
  let conversationId = item.conversationId;

  return (
    <Handoff>
      <HandoffIcon>
        <RiShareForwardLine />
      </HandoffIcon>
      <HandoffMain>
        <HandoffKicker>
          Handed off to
          <AgentOrb
            size={14}
            state="idle"
            variant={context.orbVariant}
            assistantSlug={item.assistant.slug}
          />
          <strong>{item.assistant.name}</strong>
        </HandoffKicker>
        <HandoffTitle>{item.title}</HandoffTitle>
        {item.error ? (
          <HandoffError>{item.error.message}</HandoffError>
        ) : (
          item.description && <HandoffDescription>{item.description}</HandoffDescription>
        )}
      </HandoffMain>
      {item.status == 'running' || item.status == 'pending' ? (
        <Spinner />
      ) : (
        conversationId &&
        !item.error &&
        !context.readOnly && (
          <Button
            size="1"
            variant="outline"
            onClick={() => context.openConversation(conversationId)}
          >
            Open Conversation
          </Button>
        )
      )}
    </Handoff>
  );
};

let Divider = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  color: ${theme.colors.gray600};
  font-size: 12px;
  padding: 2px 0;

  svg {
    width: 14px;
    height: 14px;
    flex: none;
  }

  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: repeating-linear-gradient(
      90deg,
      ${theme.colors.gray400} 0 4px,
      transparent 4px 8px
    );
  }
`;

let formatTokens = (value: number | undefined) =>
  value == null
    ? '?'
    : value >= 1000
      ? `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`
      : `${value}`;

let CompactionSegment = ({ item }: { item: StateItemOf<'compaction'> }) => (
  <Divider>
    <RiContractUpDownLine />
    {item.status == 'running' ? (
      <Shimmer>Compacting context</Shimmer>
    ) : (
      `Context compacted · ${formatTokens(item.tokensBefore)} → ${formatTokens(item.tokensAfter)} tokens`
    )}
  </Divider>
);

export let Callout = styled.div`
  border: 1px solid color-mix(in srgb, ${theme.colors.red900} 28%, transparent);
  background: color-mix(in srgb, ${theme.colors.red900} 4%, white);
  border-radius: 10px;
  padding: 10px 10px 10px 12px;
  display: flex;
  gap: 10px;
  align-items: flex-start;
  font-size: 13px;
  color: #9f1d22;

  & > svg {
    width: 16px;
    height: 16px;
    margin-top: 1px;
    flex: none;
  }
`;

export let CalloutBody = styled.div`
  flex: 1;
  line-height: 1.5;
  min-width: 0;
  overflow-wrap: anywhere;
`;

export let CalloutSub = styled.div`
  color: color-mix(in srgb, #9f1d22 70%, white);
  font-size: 12.5px;
`;

export let ErrorCallout = (p: { message: string; children?: React.ReactNode }) => (
  <Callout>
    <RiErrorWarningLine />
    <CalloutBody>{p.message}</CalloutBody>
    {p.children}
  </Callout>
);

export let SegmentView = (p: {
  segment: Segment;
  active?: boolean;
  inFold?: boolean;
  streaming?: boolean;
  verbosity: Verbosity;
}) => {
  let segment = p.segment;

  switch (segment.type) {
    case 'group':
      return <GroupView group={segment} active={!!p.active} verbosity={p.verbosity} />;

    case 'message': {
      let text = segment.item.message.parts
        .map(part => (part.type == 'text' ? part.text : ''))
        .join('');
      if (!text.trim()) return null;
      return (
        <Markdown
          text={text}
          interim={p.inFold}
          streaming={p.streaming && segment.item.status == 'running'}
        />
      );
    }

    case 'question':
      return <QuestionSegment item={segment.item} />;

    case 'approval':
      return <ApprovalSegment call={segment.call} />;

    case 'agent_handoff':
      return <HandoffSegment item={segment.item} />;

    case 'compaction':
      return <CompactionSegment item={segment.item} />;

    case 'error':
      return <ErrorCallout message={segment.item.error.message} />;
  }
};
