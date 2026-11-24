import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsSlackInstallationsCompleteOutput = {
  object: 'slack.installation';
  id: string;
  status: 'active' | 'disconnected' | 'uninstalled' | 'revoked';
  slackTeam: { id: string; name: string };
  installedBy: { memberId: string; name: string } | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapDashboardOrganizationsSlackInstallationsCompleteOutput =
  /* @__PURE__ */ mapObject<DashboardOrganizationsSlackInstallationsCompleteOutput>(
    [
      'slack_team',
      ['installed_by', 1, [1, ['member_id']]],
      'created_at',
      'updated_at'
    ],
    1
  );

export type DashboardOrganizationsSlackInstallationsCompleteBody = {
  code: string;
  state: string;
};

export let mapDashboardOrganizationsSlackInstallationsCompleteBody =
  /* @__PURE__ */ createMapper<DashboardOrganizationsSlackInstallationsCompleteBody>(
    0
  );
