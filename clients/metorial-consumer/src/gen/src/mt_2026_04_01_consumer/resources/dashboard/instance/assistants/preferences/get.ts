import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAssistantsPreferencesGetOutput = {
  object: 'assistant.preference';
  assistantId: string;
  writeApproval: 'ask' | 'allow_all';
  updatedAt: Date | null;
};

export let mapDashboardInstanceAssistantsPreferencesGetOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAssistantsPreferencesGetOutput>(
    ['assistant_id', 'write_approval', 'updated_at'],
    1
  );
