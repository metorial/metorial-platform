import { Button, theme, Tooltip } from '@metorial/ui';
import { RiArrowLeftSLine, RiArrowRightSLine, RiChat3Line } from '@remixicon/react';
import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { AgentOrb, type AgentOrbVariant } from '../agentOrb';
import { MetaChip, formatStructuredValue } from '../meta';
import { Chevron, Collapse, IconButton, Kbd, monoFont } from '../primitives';
import type { ApprovalDecision, PendingApproval } from '../transcript/grouping';
import {
  Bar,
  BarCount,
  BarText,
  Buttons,
  Card,
  Footer,
  Hint,
  Label,
  Pager,
  Sub,
  Title,
  Top
} from './question';

export type ApprovalRemember = 'conversation' | 'always';

let Operation = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 0 2px;
  min-width: 0;
`;

let Endpoint = styled.span`
  font-family: ${monoFont};
  font-size: 12px;
  color: ${theme.colors.gray800};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;

  b {
    font-weight: 600;
    margin-right: 6px;
  }
`;

let DetailsToggle = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 8px 0 0;
  padding: 0 2px;
  border: 0;
  background: none;
  font: inherit;
  font-size: 12px;
  color: ${theme.colors.gray650};
  cursor: pointer;

  &:hover {
    color: ${theme.colors.gray900};
  }
`;

let Inputs = styled.pre`
  margin: 6px 0 0;
  padding: 8px 10px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 9px;
  background: ${theme.colors.gray100};
  font-family: ${monoFont};
  font-size: 11.5px;
  line-height: 1.6;
  color: ${theme.colors.gray800};
  max-height: 180px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

let effectLabels = { read: 'Read', write: 'Write', destructive: 'Destructive' } as const;

let hasInputs = (input: unknown) =>
  input !== undefined &&
  input !== null &&
  !(typeof input == 'object' && !Array.isArray(input) && !Object.keys(input).length);

export let ApprovalCard = (p: {
  approvals: PendingApproval[];
  agentName: string;
  agentSlug: string;
  orbVariant: AgentOrbVariant;
  compact: boolean;
  submitting: boolean;
  onRespond: (
    approval: PendingApproval,
    decision: ApprovalDecision,
    remember?: ApprovalRemember
  ) => void;
  onCompose: () => void;
  error?: React.ReactNode;
}) => {
  let [index, setIndex] = useState(0);
  let [showInputs, setShowInputs] = useState(false);
  let current = p.approvals[Math.min(index, p.approvals.length - 1)]!;
  let approval = current.call.approval!;
  let destructive = approval.effect == 'destructive';
  let canRemember = approval.effect == 'write';

  useEffect(() => {
    if (index >= p.approvals.length) setIndex(Math.max(0, p.approvals.length - 1));
  }, [index, p.approvals.length]);

  let respond = (decision: ApprovalDecision, remember?: ApprovalRemember) => {
    if (p.submitting) return;
    p.onRespond(current, decision, remember);
  };

  let keyHandler = useRef<(event: KeyboardEvent) => void>(() => {});
  keyHandler.current = event => {
    let active = document.activeElement;
    let inField =
      active?.tagName == 'INPUT' ||
      active?.tagName == 'TEXTAREA' ||
      (active as HTMLElement | null)?.isContentEditable;
    if (inField || event.key != 'Enter' || event.shiftKey || destructive) return;

    event.preventDefault();
    respond('approve');
  };

  useEffect(() => {
    let listener = (event: KeyboardEvent) => keyHandler.current(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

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
          {p.agentName} needs your approval
        </Label>
        {p.approvals.length > 1 && (
          <Pager>
            <IconButton
              $size="sm"
              aria-label="Previous Approval"
              disabled={index == 0}
              onClick={() => setIndex(index - 1)}
            >
              <RiArrowLeftSLine />
            </IconButton>
            {index + 1} of {p.approvals.length}
            <IconButton
              $size="sm"
              aria-label="Next Approval"
              disabled={index >= p.approvals.length - 1}
              onClick={() => setIndex(index + 1)}
            >
              <RiArrowRightSLine />
            </IconButton>
          </Pager>
        )}
      </Top>

      <Title>{approval.title}</Title>
      <Sub>{current.item.tool.name} is waiting for you before it runs.</Sub>

      <Operation>
        <MetaChip data-tone={destructive ? 'danger' : 'warning'}>
          {effectLabels[approval.effect]}
        </MetaChip>
        {approval.path && (
          <Endpoint>
            <b>{approval.method.toUpperCase()}</b>
            {approval.path}
          </Endpoint>
        )}
      </Operation>

      {hasInputs(approval.input) && (
        <>
          <DetailsToggle
            type="button"
            aria-expanded={showInputs}
            onClick={() => setShowInputs(value => !value)}
          >
            {showInputs ? 'Hide details' : 'Show details'}
            <Chevron open={showInputs} />
          </DetailsToggle>
          <Collapse open={showInputs}>
            <Inputs>{formatStructuredValue(approval.input)}</Inputs>
          </Collapse>
        </>
      )}

      {p.error}

      <Footer>
        <Hint $compact={p.compact}>
          {!destructive && (
            <>
              <Kbd>↵</Kbd> approve
            </>
          )}
        </Hint>
        <Buttons>
          <Tooltip content="Write a message instead — it sends after you respond">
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
          <Button
            size="1"
            variant="outline"
            onClick={() => respond('deny')}
            disabled={p.submitting}
          >
            Deny
          </Button>
          <Button
            size="1"
            color={destructive ? 'red' : undefined}
            onClick={() => respond('approve')}
            loading={p.submitting}
            menu={
              canRemember
                ? [
                    { id: 'once', label: 'Just This Once', onClick: () => respond('approve') },
                    {
                      id: 'conversation',
                      label: 'Allow All Writes in This Conversation',
                      onClick: () => respond('approve', 'conversation')
                    },
                    {
                      id: 'always',
                      label: 'Always Allow Writes',
                      onClick: () => respond('approve', 'always')
                    }
                  ]
                : undefined
            }
          >
            Approve
          </Button>
        </Buttons>
      </Footer>
    </Card>
  );
};

export let ApprovalBar = (p: {
  approvals: PendingApproval[];
  agentName: string;
  agentSlug: string;
  orbVariant: AgentOrbVariant;
  compact: boolean;
  onReview: () => void;
}) => (
  <Bar>
    <AgentOrb size={16} state="listening" variant={p.orbVariant} assistantSlug={p.agentSlug} />
    <BarText>
      <b>{p.agentName} needs your approval</b>
      {!p.compact && p.approvals[0] && <span>{p.approvals[0].call.approval?.title}</span>}
    </BarText>
    {p.approvals.length > 1 && <BarCount>{p.approvals.length} pending</BarCount>}
    <Button size="1" onClick={p.onReview}>
      Review
    </Button>
  </Bar>
);
