import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsAssistantSlackInstallationsCompleteOutput = {
  object: 'assistant.slack_installation';
  id: string;
  status: 'active' | 'disconnected' | 'uninstalled' | 'revoked';
  slackTeam: { id: string; name: string };
  installedBy: { memberId: string; name: string } | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapDashboardOrganizationsAssistantSlackInstallationsCompleteOutput =
  /* @__PURE__ */ mapObject<DashboardOrganizationsAssistantSlackInstallationsCompleteOutput>(
    [
      'slack_team',
      ['installed_by', 1, [1, ['member_id']]],
      'created_at',
      'updated_at'
    ],
    1
  );

export type DashboardOrganizationsAssistantSlackInstallationsCompleteBody = {
  code: string;
  state: string;
};

export let mapDashboardOrganizationsAssistantSlackInstallationsCompleteBody =
  /* @__PURE__ */ createMapper<DashboardOrganizationsAssistantSlackInstallationsCompleteBody>(
    0
  );
