import type { AssistantLiveStateItem } from '@metorial/state';
import React, { useMemo } from 'react';
import { TranscriptContext, type TranscriptContextValue } from './context';
import { DisclosureProvider } from './disclosure';
import { buildTurnLayout, type TurnStatus } from './grouping';
import { TurnView } from './turn';
import type { Turn } from './turns';

export let AssistantTranscript = (p: { turns: Turn[]; context: TranscriptContextValue }) => {
  let layouts = useMemo(
    () =>
      p.turns.map(turn =>
        buildTurnLayout({
          turnId: turn.id,
          items: turn.items,
          status: turn.status,
          durationSeconds: turn.durationSeconds,
          capabilities: p.context.capabilities,
          verbosity: p.context.verbosity
        })
      ),
    [p.turns, p.context.capabilities, p.context.verbosity]
  );

  return (
    <TranscriptContext.Provider value={p.context}>
      <DisclosureProvider
        resetKey={`${p.context.scope.assistantConversationId}:${p.context.verbosity}`}
      >
        {p.turns.map((turn, index) => (
          <TurnView
            key={turn.id}
            turn={turn}
            layout={layouts[index]!}
            isLast={index == p.turns.length - 1}
          />
        ))}
      </DisclosureProvider>
    </TranscriptContext.Provider>
  );
};

export let AssistantTurnPreview = (p: {
  id: string;
  userText: string;
  items: AssistantLiveStateItem[];
  status: TurnStatus;
  durationSeconds: number;
  agent: { name: string; slug: string };
}) => {
  let turn = useMemo<Turn>(
    () => ({
      id: p.id,
      userMessage: null,
      userText: p.userText,
      assistantMessage: null,
      items: p.items,
      status: p.status,
      durationSeconds: p.durationSeconds,
      startedAt: null,
      isLive: false
    }),
    [p.id, p.userText, p.items, p.status, p.durationSeconds]
  );

  let context = useMemo<TranscriptContextValue>(
    () => ({
      scope: { organizationId: '', instanceId: '', assistantConversationId: p.id },
      agent: { name: p.agent.name, shortName: p.agent.name, slug: p.agent.slug },
      orbVariant: 'nebula',
      verbosity: 'summary',
      capabilities: { todos: true, questions: true },
      isBusy: false,
      readOnly: true,
      getNode: () => undefined,
      selectMessage: () => {},
      openConversation: () => {},
      regenerate: async () => {},
      submitEdit: async () => false
    }),
    [p.id, p.agent.name, p.agent.slug]
  );

  return <AssistantTranscript turns={[turn]} context={context} />;
};

export * from './context';
export * from './grouping';
export * from './turns';
