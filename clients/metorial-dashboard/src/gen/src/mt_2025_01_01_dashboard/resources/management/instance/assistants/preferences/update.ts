import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAssistantsPreferencesUpdateOutput = {
  object: 'assistant.preference';
  assistantId: string;
  writeApproval: 'ask' | 'allow_all';
  updatedAt: Date | null;
};

export let mapManagementInstanceAssistantsPreferencesUpdateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAssistantsPreferencesUpdateOutput>(
    ['assistant_id', 'write_approval', 'updated_at'],
    1
  );

export type ManagementInstanceAssistantsPreferencesUpdateBody = {
  writeApproval: 'ask' | 'allow_all';
};

export let mapManagementInstanceAssistantsPreferencesUpdateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAssistantsPreferencesUpdateBody>([
    'write_approval'
  ]);
