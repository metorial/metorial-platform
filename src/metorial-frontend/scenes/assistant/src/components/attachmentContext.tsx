import { createContext, useContext } from 'react';

export type AssistantAttachmentContextValue = {
  conversationId: string;
};

export let AssistantAttachmentContext = createContext<AssistantAttachmentContextValue | null>(
  null
);

export let useAssistantAttachmentScope = () => useContext(AssistantAttachmentContext);
