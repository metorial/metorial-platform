import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AssistantsPreferencesGetOutput = {
  object: 'assistant.preference';
  assistantId: string;
  writeApproval: 'ask' | 'allow_all';
  updatedAt: Date | null;
};

export let mapAssistantsPreferencesGetOutput =
  /* @__PURE__ */ mapObject<AssistantsPreferencesGetOutput>(
    ['assistant_id', 'write_approval', 'updated_at'],
    1
  );
