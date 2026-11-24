import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsAssistantSlackInstallationsListOutput = {
  object: 'list';
  items: {
    object: 'assistant.slack_installation';
    id: string;
    status: 'active' | 'disconnected' | 'uninstalled' | 'revoked';
    slackTeam: { id: string; name: string };
    installedBy: { memberId: string; name: string } | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardOrganizationsAssistantSlackInstallationsListOutput =
  /* @__PURE__ */ createMapper<DashboardOrganizationsAssistantSlackInstallationsListOutput>(
    [
      7,
      [
        1,
        [
          'slack_team',
          ['installed_by', 1, [1, ['member_id']]],
          'created_at',
          'updated_at'
        ]
      ]
    ],
    1
  );
