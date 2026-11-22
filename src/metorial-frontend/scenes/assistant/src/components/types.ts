export type AssistantSuggestion = {
  id: string;
  label: string;
  prompt: string;
};

export type AssistantModelOption = {
  id: string;
  label: string;
  description?: string | null;
};

export type AssistantConversationNavigationState = {
  initialPrompt?: string;
  initialModelId?: string;
  initialAttachments?: {
    id: string;
    name: string;
    mediaType: string;
    kind: 'text' | 'image';
    size: number;
  }[];
} | null;

export type AssistantPermissionMode = 'ask' | 'allow_all';

export type AssistantPermissionControl = {
  value: AssistantPermissionMode;
  onChange?: (value: AssistantPermissionMode) => void;
  disabled?: boolean;
  hint?: string;
};
