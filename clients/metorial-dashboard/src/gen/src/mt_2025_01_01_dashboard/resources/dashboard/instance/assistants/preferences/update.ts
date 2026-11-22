import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAssistantsPreferencesUpdateOutput = {
  object: 'assistant.preference';
  assistantId: string;
  writeApproval: 'ask' | 'allow_all';
  updatedAt: Date | null;
};

export let mapDashboardInstanceAssistantsPreferencesUpdateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAssistantsPreferencesUpdateOutput>(
    ['assistant_id', 'write_approval', 'updated_at'],
    1
  );

export type DashboardInstanceAssistantsPreferencesUpdateBody = {
  writeApproval: 'ask' | 'allow_all';
};

export let mapDashboardInstanceAssistantsPreferencesUpdateBody =
  /* @__PURE__ */ mapObject<DashboardInstanceAssistantsPreferencesUpdateBody>([
    'write_approval'
  ]);
