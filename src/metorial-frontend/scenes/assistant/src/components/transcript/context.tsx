import type {
  AssistantConversationHistoryNode,
  AssistantConversationMessage
} from '@metorial/state';
import { createContext, useContext } from 'react';
import type { AgentOrbVariant } from '../agentOrb';
import type { AgentCapabilities, Verbosity } from './grouping';
import type { Turn } from './turns';

export type TranscriptScope = {
  organizationId: string;
  instanceId: string;
  assistantConversationId: string;
};

export type TranscriptContextValue = {
  scope: TranscriptScope;
  agent: { name: string; shortName: string; slug: string };
  orbVariant: AgentOrbVariant;
  verbosity: Verbosity;
  capabilities: AgentCapabilities;
  isBusy: boolean;
  readOnly?: boolean;
  getNode: (messageId: string) => AssistantConversationHistoryNode | undefined;
  selectMessage: (messageId: string) => void;
  openConversation: (conversationId: string) => void;
  regenerate: (turn: Turn) => Promise<void>;
  submitEdit: (message: AssistantConversationMessage, text: string) => Promise<boolean>;
};

export let TranscriptContext = createContext<TranscriptContextValue | null>(null);

export let useTranscriptContext = () => {
  let context = useContext(TranscriptContext);
  if (!context) throw new Error('TranscriptContext is not available');
  return context;
};
