import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAssistantsPreferencesGetOutput = {
  object: 'assistant.preference';
  assistantId: string;
  writeApproval: 'ask' | 'allow_all';
  updatedAt: Date | null;
};

export let mapManagementInstanceAssistantsPreferencesGetOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAssistantsPreferencesGetOutput>(
    ['assistant_id', 'write_approval', 'updated_at'],
    1
  );
