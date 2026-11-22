import { createContext, useContext, type ComponentType } from 'react';

export type AssistantApprovalRemember = 'conversation' | 'always';

export type AssistantApprovalResponse = {
  messageId: string;
  toolCallId: string;
  decision: 'approve' | 'deny';
  remember?: AssistantApprovalRemember;
};

export type AssistantApprovalContextValue = {
  respond: (response: AssistantApprovalResponse) => Promise<boolean>;
  isResponding: boolean;
  RenderError: ComponentType;
};

export let AssistantApprovalContext = createContext<AssistantApprovalContextValue | null>(
  null
);

export let useAssistantApprovals = () => useContext(AssistantApprovalContext);
