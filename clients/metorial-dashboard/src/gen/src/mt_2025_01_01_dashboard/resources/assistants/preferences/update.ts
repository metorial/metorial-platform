import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AssistantsPreferencesUpdateOutput = {
  object: 'assistant.preference';
  assistantId: string;
  writeApproval: 'ask' | 'allow_all';
  updatedAt: Date | null;
};

export let mapAssistantsPreferencesUpdateOutput =
  /* @__PURE__ */ mapObject<AssistantsPreferencesUpdateOutput>(
    ['assistant_id', 'write_approval', 'updated_at'],
    1
  );

export type AssistantsPreferencesUpdateBody = {
  writeApproval: 'ask' | 'allow_all';
};

export let mapAssistantsPreferencesUpdateBody =
  /* @__PURE__ */ mapObject<AssistantsPreferencesUpdateBody>([
    'write_approval'
  ]);
