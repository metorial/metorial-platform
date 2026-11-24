import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsSlackInstallationsDeleteOutput = {
  object: 'slack.installation';
  id: string;
  status: 'active' | 'disconnected' | 'uninstalled' | 'revoked';
  slackTeam: { id: string; name: string };
  installedBy: { memberId: string; name: string } | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapDashboardOrganizationsSlackInstallationsDeleteOutput =
  /* @__PURE__ */ mapObject<DashboardOrganizationsSlackInstallationsDeleteOutput>(
    [
      'slack_team',
      ['installed_by', 1, [1, ['member_id']]],
      'created_at',
      'updated_at'
    ],
    1
  );
