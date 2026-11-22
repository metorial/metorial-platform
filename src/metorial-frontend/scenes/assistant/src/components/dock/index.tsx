import type { AssistantQueuedMessage, AssistantQuestionAnswers } from '@metorial/state';
import { theme } from '@metorial/ui';
import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import type { AgentOrbState, AgentOrbVariant } from '../agentOrb';
import { Column } from '../layout';
import { AutoHeight, Collapse } from '../primitives';
import type {
  ApprovalDecision,
  PendingApproval,
  StateItemOf,
  TurnStatus
} from '../transcript/grouping';
import { ApprovalBar, ApprovalCard, type ApprovalRemember } from './approval';
import {
  Composer,
  type AssistantComposerAttachments,
  type AssistantComposerSkills,
  type ComposerMode
} from './composer';
import { QuestionBar, QuestionCard, useQuestionState } from './question';
import { QueuedMessages } from './queued';
import { TodoTray } from './tray';
import type { AssistantModelOption, AssistantPermissionControl } from '../types';

export type Density = 'page' | 'sidebar';

let DockRoot = styled.div<{ $density: Density }>`
  --bleed: ${p => (p.$density == 'sidebar' ? 8 : 15)}px;
  flex: none;
  position: relative;
  padding-bottom: 14px;
  background: ${theme.colors.background};

  &::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: -24px;
    height: 24px;
    background: linear-gradient(to bottom, rgba(255, 255, 255, 0), ${theme.colors.background});
    pointer-events: none;
  }
`;

let Bleed = styled.div`
  margin: 0 calc(-1 * var(--bleed));
`;

let DockColumn = styled.div`
  display: flex;
  flex-direction: column;
`;

export let Dock = React.forwardRef<
  HTMLTextAreaElement,
  {
    density: Density;
    agentName: string;
    agentSlug: string;
    orbVariant: AgentOrbVariant;
    orbState: AgentOrbState;

    queue: AssistantQueuedMessage[];
    onEditQueued: (message: AssistantQueuedMessage) => void;
    onSendNowQueued: (message: AssistantQueuedMessage) => Promise<unknown>;
    onRemoveQueued: (message: AssistantQueuedMessage) => Promise<unknown>;

    todos: StateItemOf<'todos'>['todos'] | null;
    turnId: string | null;
    turnStatus: TurnStatus | null;

    question: StateItemOf<'question'> | null;
    questionSubmitting: boolean;
    onAnswer: (item: StateItemOf<'question'>, answers: AssistantQuestionAnswers) => void;

    approvals?: PendingApproval[];
    approvalSubmitting?: boolean;
    approvalError?: React.ReactNode;
    onRespondApproval?: (
      approval: PendingApproval,
      decision: ApprovalDecision,
      remember?: ApprovalRemember
    ) => void;

    draft: string;
    onDraftChange: (value: string) => void;
    composerMode: ComposerMode;
    submitting: boolean;
    stopping: boolean;
    onSend: () => void;
    onStop: () => void;
    modelOptions: AssistantModelOption[];
    selectedModelId?: string;
    onSelectModel: (id: string) => void;
    modelSelectorDisabled?: boolean;
    placeholder?: string;
    attachments?: AssistantComposerAttachments;
    skills?: AssistantComposerSkills;
    permission?: AssistantPermissionControl;
  }
>((p, ref) => {
  let [composing, setComposing] = useState(false);
  let [questionState, setQuestionState] = useQuestionState(p.question);
  let compact = p.density == 'sidebar';
  let approvals = p.approvals ?? [];
  let approving = approvals.length > 0;
  let asking = !!p.question || approving;
  let approvalKey = approvals.map(approval => approval.call.id).join(',');

  useEffect(() => {
    setComposing(false);
  }, [p.question?.id, approvalKey]);

  let focusComposer = () =>
    window.requestAnimationFrame(() => {
      let input = ref && typeof ref == 'object' ? ref.current : null;
      input?.focus();
    });

  let showTray = !!p.todos?.length;
  let showComposer = !asking || composing;

  return (
    <DockRoot $density={p.density}>
      <Column $density={p.density}>
        <DockColumn>
          <QueuedMessages
            messages={p.queue}
            asking={asking}
            compact={compact}
            onEdit={message => {
              p.onEditQueued(message);
              if (asking) setComposing(true);
              focusComposer();
            }}
            onSendNow={p.onSendNowQueued}
            onRemove={p.onRemoveQueued}
          />

          <Collapse open={showTray} duration={0.34}>
            {p.todos && (
              <TodoTray
                todos={p.todos}
                turnId={p.turnId}
                turnStatus={p.turnStatus}
                asking={asking}
              />
            )}
          </Collapse>

          <Bleed>
            <Collapse open={asking} duration={0.34}>
              {approving && (
                <AutoHeight>
                  {composing ? (
                    <ApprovalBar
                      key="bar"
                      approvals={approvals}
                      agentName={p.agentName}
                      agentSlug={p.agentSlug}
                      orbVariant={p.orbVariant}
                      compact={compact}
                      onReview={() => setComposing(false)}
                    />
                  ) : (
                    <ApprovalCard
                      key="card"
                      approvals={approvals}
                      agentName={p.agentName}
                      agentSlug={p.agentSlug}
                      orbVariant={p.orbVariant}
                      compact={compact}
                      submitting={!!p.approvalSubmitting}
                      error={p.approvalError}
                      onRespond={(approval, decision, remember) =>
                        p.onRespondApproval?.(approval, decision, remember)
                      }
                      onCompose={() => {
                        setComposing(true);
                        focusComposer();
                      }}
                    />
                  )}
                </AutoHeight>
              )}
              {!approving && p.question && (
                <AutoHeight>
                  {composing ? (
                    <QuestionBar
                      key="bar"
                      item={p.question}
                      state={questionState}
                      agentName={p.agentName}
                      agentSlug={p.agentSlug}
                      orbVariant={p.orbVariant}
                      compact={compact}
                      onAnswer={() => setComposing(false)}
                    />
                  ) : (
                    <QuestionCard
                      key="card"
                      item={p.question}
                      state={questionState}
                      onStateChange={state =>
                        setQuestionState(current => ({ ...current, ...state }))
                      }
                      agentName={p.agentName}
                      agentSlug={p.agentSlug}
                      orbVariant={p.orbVariant}
                      compact={compact}
                      submitting={p.questionSubmitting}
                      onSubmit={answers => p.onAnswer(p.question!, answers)}
                      onCompose={() => {
                        setComposing(true);
                        focusComposer();
                      }}
                    />
                  )}
                </AutoHeight>
              )}
            </Collapse>

            <Collapse open={showComposer} duration={0.34} keepMounted>
              <Composer
                ref={ref}
                value={p.draft}
                onChange={p.onDraftChange}
                mode={p.composerMode}
                submitting={p.submitting}
                stopping={p.stopping}
                onSend={p.onSend}
                onStop={p.onStop}
                agentName={p.agentName}
                agentSlug={p.agentSlug}
                orbVariant={p.orbVariant}
                orbState={p.orbState}
                modelOptions={p.modelOptions}
                selectedModelId={p.selectedModelId}
                onSelectModel={p.onSelectModel}
                modelSelectorDisabled={p.modelSelectorDisabled}
                placeholder={
                  p.placeholder ??
                  (approving ? 'Write a message — it sends after you respond…' : undefined)
                }
                attachments={p.attachments}
                skills={p.skills}
                permission={p.permission}
              />
            </Collapse>
          </Bleed>
        </DockColumn>
      </Column>
    </DockRoot>
  );
});
