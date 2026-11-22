import type { AssistantQuestionAnswers } from '@metorial/state';
import { Button, theme, Tooltip } from '@metorial/ui';
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiChat3Line,
  RiCheckLine
} from '@remixicon/react';
import React, { useEffect, useRef, useState } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import styled, { css, keyframes } from 'styled-components';
import { AgentOrb, type AgentOrbVariant } from '../agentOrb';
import { ease, fadeIn, IconButton, Kbd, shadowMedium, shadowSmall } from '../primitives';
import type { StateItemOf } from '../transcript/grouping';

type QuestionItem = StateItemOf<'question'>;
type Draft = { optionIds: string[]; other: string; skipped?: boolean };

let inNext = keyframes`
  from { opacity: 0; transform: translateX(18px); filter: blur(2px); }
`;

let inPrev = keyframes`
  from { opacity: 0; transform: translateX(-18px); filter: blur(2px); }
`;

export let Card = styled.div`
  border: 1px solid ${theme.colors.gray450};
  border-radius: 14px;
  background: ${theme.colors.background};
  box-shadow: ${shadowMedium};
  padding: 12px calc(var(--bleed) - 3px) 10px;
  animation: ${fadeIn} 0.24s ${ease} both;
`;

export let Top = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
`;

export let Label = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: ${theme.colors.gray650};
`;

export let Pager = styled.span`
  display: flex;
  align-items: center;
  gap: 2px;
  font-size: 12px;
  color: ${theme.colors.gray600};
  font-variant-numeric: tabular-nums;
`;

let Body = styled.div<{ $direction: 'next' | 'prev' | null }>`
  ${p =>
    p.$direction &&
    css`
      animation: ${p.$direction == 'next' ? inNext : inPrev} 0.34s ${ease} 0.06s both;
    `}
`;

export let Title = styled.div`
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.45;
  padding: 0 2px;
`;

export let Sub = styled.div`
  font-size: 12.5px;
  color: ${theme.colors.gray650};
  margin-top: 2px;
  padding: 0 2px;
`;

let Options = styled.div`
  display: grid;
  gap: 2px;
  margin-top: 10px;
`;

let optionStyles = css<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 38px;
  padding: 6px 10px 6px 8px;
  border-radius: 9px;
  border: 1px solid ${p => (p.$active ? theme.colors.gray400 : 'transparent')};
  background: ${p => (p.$active ? theme.colors.gray200 : 'transparent')};
  font: inherit;
  text-align: left;
  color: ${theme.colors.foreground};
  cursor: pointer;
  transition:
    background 0.12s,
    border-color 0.12s;

  &:hover {
    background: ${theme.colors.gray200};
  }
`;

let Option = styled.button<{ $active: boolean }>`
  ${optionStyles}
`;

let OtherOption = styled.label<{ $active: boolean; $free?: boolean }>`
  ${optionStyles}
  cursor: text;

  ${p =>
    p.$free &&
    css`
      align-items: flex-start;
      border-color: ${theme.colors.gray350};
    `}

  input,
  textarea {
    flex: 1;
    border: 0;
    outline: 0;
    background: transparent;
    font: inherit;
    font-size: 13.5px;
    padding: 0;
    resize: none;
    color: ${theme.colors.foreground};
  }

  textarea {
    min-height: 60px;
    line-height: 1.5;
    padding-top: 2px;
  }
`;

let NumberBox = styled.span<{ $active: boolean; $square: boolean }>`
  width: 20px;
  height: 20px;
  border-radius: ${p => (p.$square ? 5 : 6)}px;
  border: 1px solid ${p => (p.$active ? theme.colors.gray900 : theme.colors.gray400)};
  font-size: 11px;
  display: grid;
  place-items: center;
  color: ${p => (p.$active ? 'white' : theme.colors.gray700)};
  background: ${p => (p.$active ? theme.colors.gray900 : theme.colors.background)};
  flex: none;
  font-variant-numeric: tabular-nums;
  transition:
    background 0.12s,
    color 0.12s,
    border-color 0.12s;

  svg {
    width: 13px;
    height: 13px;
  }
`;

let OptionMain = styled.span`
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
`;

let OptionLabel = styled.span`
  font-size: 13.5px;
  font-weight: 500;
`;

let OptionDescription = styled.span`
  font-size: 12px;
  color: ${theme.colors.gray650};
`;

let OptionCheck = styled(RiCheckLine)`
  margin-left: auto;
  width: 16px;
  height: 16px;
  color: ${theme.colors.gray900};
  flex: none;
`;

export let Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid ${theme.colors.gray300};
`;

export let Hint = styled.span<{ $compact: boolean }>`
  font-size: 11.5px;
  color: ${theme.colors.gray600};
  display: ${p => (p.$compact ? 'none' : 'flex')};
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  overflow: hidden;
`;

export let Buttons = styled.div`
  display: flex;
  gap: 6px;
  margin-left: auto;
`;

export let Bar = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
  padding: 8px 8px 8px calc(var(--bleed) - 3px);
  border: 1px solid ${theme.colors.gray450};
  border-radius: 12px;
  background: ${theme.colors.background};
  box-shadow: ${shadowSmall};
  animation: ${fadeIn} 0.24s ${ease} both;
`;

export let BarText = styled.span`
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;

  b {
    font-weight: 500;
    color: ${theme.colors.gray900};
    flex: none;
  }

  span {
    color: ${theme.colors.gray600};
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

export let BarCount = styled.span`
  font-size: 11.5px;
  color: ${theme.colors.gray600};
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

let emptyDraft = (): Draft => ({ optionIds: [], other: '' });

let isAnswered = (draft: Draft | undefined) =>
  !!draft && (draft.skipped || draft.optionIds.length > 0 || !!draft.other.trim());

export let toAnswers = (item: QuestionItem, drafts: Record<string, Draft>) => {
  let answers: AssistantQuestionAnswers = {};

  for (let question of item.questions) {
    let draft = drafts[question.id];
    answers[question.id] =
      !draft || draft.skipped || (!draft.optionIds.length && !draft.other.trim())
        ? { skipped: true }
        : {
            optionIds: draft.optionIds,
            other: draft.other.trim() || undefined
          };
  }

  return answers;
};

export type QuestionState = {
  index: number;
  drafts: Record<string, Draft>;
};

export let useQuestionState = (item: QuestionItem | null) => {
  let [state, setState] = useState<{ itemId: string | null } & QuestionState>({
    itemId: null,
    index: 0,
    drafts: {}
  });

  if (item && state.itemId != item.id) {
    let fresh = { itemId: item.id, index: 0, drafts: {} };
    setState(fresh);
    return [fresh, setState] as const;
  }

  return [state, setState] as const;
};

export let QuestionCard = (p: {
  item: QuestionItem;
  state: QuestionState;
  onStateChange: (state: QuestionState) => void;
  agentName: string;
  agentSlug: string;
  orbVariant: AgentOrbVariant;
  compact: boolean;
  submitting: boolean;
  onSubmit: (answers: AssistantQuestionAnswers) => void;
  onCompose: () => void;
}) => {
  let questions = p.item.questions;
  let index = Math.min(p.state.index, questions.length - 1);
  let question = questions[index]!;
  let draft = p.state.drafts[question.id] ?? emptyDraft();
  let options = question.options ?? [];
  let isLast = index == questions.length - 1;
  let canContinue = draft.optionIds.length > 0 || !!draft.other.trim();
  let otherRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  let previousIndex = useRef(index);
  let direction: 'next' | 'prev' | null =
    previousIndex.current == index ? null : index > previousIndex.current ? 'next' : 'prev';

  useEffect(() => {
    previousIndex.current = index;
  }, [index]);

  let setDraft = (next: Draft) =>
    p.onStateChange({ ...p.state, drafts: { ...p.state.drafts, [question.id]: next } });

  let goTo = (nextIndex: number) => p.onStateChange({ ...p.state, index: nextIndex });

  let advance = (drafts: Record<string, Draft>) => {
    if (!isLast) {
      p.onStateChange({ index: index + 1, drafts });
      return;
    }
    p.onStateChange({ index, drafts });
    p.onSubmit(toAnswers(p.item, drafts));
  };

  let selectOption = (optionIndex: number) => {
    let option = options[optionIndex];
    if (!option) return;

    if (question.multiSelect) {
      let selected = draft.optionIds.includes(option.id);
      setDraft({
        ...draft,
        skipped: false,
        optionIds: selected
          ? draft.optionIds.filter(id => id != option.id)
          : [...draft.optionIds, option.id]
      });
      return;
    }

    setDraft({ optionIds: [option.id], other: '' });
  };

  let next = () => {
    if (!canContinue || p.submitting) return;
    advance({ ...p.state.drafts, [question.id]: { ...draft, skipped: false } });
  };

  let skip = () => {
    if (p.submitting) return;
    advance({ ...p.state.drafts, [question.id]: { optionIds: [], other: '', skipped: true } });
  };

  let keyHandler = useRef<(event: KeyboardEvent) => void>(() => {});
  keyHandler.current = event => {
    let active = document.activeElement;
    let inField = active?.tagName == 'INPUT' || active?.tagName == 'TEXTAREA';
    let inOther = active == otherRef.current;

    if (!inField && /^[1-9]$/.test(event.key)) {
      let optionIndex = Number(event.key) - 1;
      if (optionIndex < options.length) selectOption(optionIndex);
      else if (optionIndex == options.length && question.allowOther) otherRef.current?.focus();
      event.preventDefault();
    }

    if (event.key == 'Enter' && !event.shiftKey && (!inField || inOther) && canContinue) {
      event.preventDefault();
      next();
    }
  };

  useEffect(() => {
    let listener = (event: KeyboardEvent) => keyHandler.current(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  let optionCount = options.length + (question.allowOther && options.length ? 1 : 0);

  return (
    <Card>
      <Top>
        <Label>
          <AgentOrb
            size={16}
            state="listening"
            variant={p.orbVariant}
            assistantSlug={p.agentSlug}
          />
          {p.agentName} needs your input
        </Label>
        {questions.length > 1 && (
          <Pager>
            <IconButton
              $size="sm"
              aria-label="Previous Question"
              disabled={index == 0}
              onClick={() => goTo(index - 1)}
            >
              <RiArrowLeftSLine />
            </IconButton>
            {index + 1} of {questions.length}
            <IconButton
              $size="sm"
              aria-label="Next Question"
              disabled={isLast}
              onClick={() => goTo(index + 1)}
            >
              <RiArrowRightSLine />
            </IconButton>
          </Pager>
        )}
      </Top>

      <Body key={question.id} $direction={direction}>
        <Title>{question.title}</Title>
        {question.multiSelect && options.length ? (
          <Sub>Select all that apply</Sub>
        ) : (
          question.description && <Sub>{question.description}</Sub>
        )}

        <Options>
          {options.map((option, optionIndex) => {
            let active = draft.optionIds.includes(option.id);
            return (
              <Option
                key={option.id}
                type="button"
                $active={active}
                onClick={() => selectOption(optionIndex)}
              >
                <NumberBox $active={active} $square={question.multiSelect}>
                  {active && question.multiSelect ? <RiCheckLine /> : optionIndex + 1}
                </NumberBox>
                <OptionMain>
                  <OptionLabel>{option.label}</OptionLabel>
                  {option.description && (
                    <OptionDescription>{option.description}</OptionDescription>
                  )}
                </OptionMain>
                {active && !question.multiSelect && <OptionCheck />}
              </Option>
            );
          })}

          {options.length > 0 && question.allowOther && (
            <OtherOption $active={!!draft.other}>
              <NumberBox $active={false} $square={false}>
                {options.length + 1}
              </NumberBox>
              <input
                ref={element => {
                  otherRef.current = element;
                }}
                placeholder="Something else…"
                autoComplete="off"
                value={draft.other}
                onChange={event => {
                  let other = event.currentTarget.value;
                  setDraft({
                    ...draft,
                    other,
                    optionIds: !question.multiSelect && other ? [] : draft.optionIds
                  });
                }}
              />
            </OtherOption>
          )}

          {options.length == 0 && (
            <OtherOption $active={false} $free>
              <TextareaAutosize
                ref={element => {
                  otherRef.current = element;
                }}
                autoFocus
                minRows={3}
                maxRows={8}
                placeholder="Type your answer…"
                value={draft.other}
                onChange={event => setDraft({ ...draft, other: event.currentTarget.value })}
              />
            </OtherOption>
          )}
        </Options>
      </Body>

      <Footer>
        <Hint $compact={p.compact}>
          {optionCount > 0 && (
            <>
              <Kbd>1</Kbd>–<Kbd>{optionCount}</Kbd> select ·
            </>
          )}{' '}
          <Kbd>↵</Kbd> {isLast ? 'submit' : 'next'}
        </Hint>
        <Buttons>
          <Tooltip content="Write a message instead — it sends after you answer">
            <Button
              size="1"
              variant="ghost"
              iconLeft={<RiChat3Line />}
              onClick={p.onCompose}
              disabled={p.submitting}
            >
              {p.compact ? undefined : 'Message'}
            </Button>
          </Tooltip>
          <Button size="1" variant="ghost" onClick={skip} disabled={p.submitting}>
            Skip
          </Button>
          <Button
            size="1"
            onClick={next}
            disabled={!canContinue}
            loading={p.submitting && isLast}
          >
            {isLast ? (questions.length > 1 ? 'Submit Answers' : 'Submit') : 'Next'}
          </Button>
        </Buttons>
      </Footer>
    </Card>
  );
};

export let QuestionBar = (p: {
  item: QuestionItem;
  state: QuestionState;
  agentName: string;
  agentSlug: string;
  orbVariant: AgentOrbVariant;
  compact: boolean;
  onAnswer: () => void;
}) => {
  let questions = p.item.questions;
  let current = questions[Math.min(p.state.index, questions.length - 1)];
  let left = questions.filter(question => !isAnswered(p.state.drafts[question.id])).length;

  return (
    <Bar>
      <AgentOrb
        size={16}
        state="listening"
        variant={p.orbVariant}
        assistantSlug={p.agentSlug}
      />
      <BarText>
        <b>{p.agentName} needs your input</b>
        {!p.compact && current && <span>{current.title}</span>}
      </BarText>
      {questions.length > 1 && <BarCount>{left} left</BarCount>}
      <Button size="1" onClick={p.onAnswer}>
        Answer
      </Button>
    </Bar>
  );
};
