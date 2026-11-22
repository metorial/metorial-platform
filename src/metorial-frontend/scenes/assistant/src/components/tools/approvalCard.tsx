import type { AssistantLiveStateItem } from '@metorial/state';
import { Button, theme } from '@metorial/ui';
import { useState } from 'react';
import styled from 'styled-components';
import { useAssistantApprovals } from '../approvalContext';
import {
  JsonBlock,
  ToolContentStack,
  ToolDetail,
  ToolMetaChip,
  ToolMetaRow,
  ToolPathTag,
  ToolSection,
  ToolSectionLabel,
  ToolSurfaceCard
} from './shared';

type ToolItem = Extract<AssistantLiveStateItem, { type: 'tool' }>;
type ToolCall = ToolItem['calls'][number];

export let hasOpenApproval = (call: ToolCall) =>
  call.status == 'waiting_for_user' && !!call.approval && !call.approval.decision;

let ApprovalSurface = styled(ToolSurfaceCard)`
  gap: 14px;
  padding: 14px 16px;
  border-color: color-mix(in srgb, ${theme.colors.orange800} 28%, transparent);
`;

let ApprovalHeading = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

let ApprovalTitle = styled.p`
  font-size: 14px;
  font-weight: 600;
  color: ${theme.colors.foreground};
`;

let ApprovalActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;

let getEffectLabel = (effect: 'read' | 'write' | 'destructive') =>
  effect == 'destructive' ? 'Destructive' : effect == 'write' ? 'Write' : 'Read';

export let ApprovalCard = (p: { toolName: string; call: ToolCall; messageId?: string }) => {
  let approvals = useAssistantApprovals();
  let [pendingDecision, setPendingDecision] = useState<'approve' | 'deny' | null>(null);
  let [submittedDecision, setSubmittedDecision] = useState<'approve' | 'deny' | null>(null);

  let approval = p.call.approval!;
  let canRemember = approval.effect == 'write';
  let canRespond = !!approvals && !!p.messageId && !submittedDecision;

  let respond = async (decision: 'approve' | 'deny', remember?: 'conversation' | 'always') => {
    if (!approvals || !p.messageId) return;

    setPendingDecision(decision);

    let ok = await approvals.respond({
      messageId: p.messageId,
      toolCallId: p.call.id,
      decision,
      remember
    });

    setPendingDecision(null);
    if (ok) setSubmittedDecision(decision);
  };

  return (
    <ApprovalSurface>
      <ApprovalHeading>
        <ToolContentStack>
          <ApprovalTitle>{approval.title}</ApprovalTitle>
          <ToolDetail>
            {p.toolName} is waiting for your approval to run this action.
          </ToolDetail>
        </ToolContentStack>

        <ToolMetaRow>
          <ToolMetaChip data-tone={approval.effect == 'destructive' ? 'danger' : 'warning'}>
            {getEffectLabel(approval.effect)}
          </ToolMetaChip>
        </ToolMetaRow>
      </ApprovalHeading>

      <ToolPathTag>
        {approval.method.toUpperCase()} {approval.path}
      </ToolPathTag>

      {approval.input !== undefined && approval.input !== null ? (
        <ToolSection>
          <ToolSectionLabel>Inputs</ToolSectionLabel>
          <JsonBlock value={approval.input} />
        </ToolSection>
      ) : null}

      <ApprovalActions>
        {submittedDecision ? (
          <ToolDetail>
            {submittedDecision == 'approve' ? 'Approved. Resuming.' : 'Denied. Resuming.'}
          </ToolDetail>
        ) : (
          <>
            <Button
              type="button"
              size="2"
              color={approval.effect == 'destructive' ? 'red' : undefined}
              disabled={!canRespond || approvals?.isResponding}
              loading={pendingDecision == 'approve'}
              menu={
                canRemember && canRespond
                  ? [
                      {
                        id: 'once',
                        label: 'Just This Once',
                        onClick: () => void respond('approve')
                      },
                      {
                        id: 'conversation',
                        label: 'Allow All Writes in This Conversation',
                        onClick: () => void respond('approve', 'conversation')
                      },
                      {
                        id: 'always',
                        label: 'Always Allow Writes',
                        onClick: () => void respond('approve', 'always')
                      }
                    ]
                  : undefined
              }
              onClick={() => void respond('approve')}
            >
              Approve
            </Button>

            <Button
              type="button"
              size="2"
              variant="outline"
              disabled={!canRespond || approvals?.isResponding}
              loading={pendingDecision == 'deny'}
              onClick={() => void respond('deny')}
            >
              Deny
            </Button>
          </>
        )}
      </ApprovalActions>

      {approvals ? <approvals.RenderError /> : null}
    </ApprovalSurface>
  );
};
