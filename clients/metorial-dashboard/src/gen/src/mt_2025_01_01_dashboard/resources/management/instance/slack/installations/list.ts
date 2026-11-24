import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceSlackInstallationsListOutput = {
  object: 'list';
  items: {
    object: 'slack.installation';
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

export let mapManagementInstanceSlackInstallationsListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceSlackInstallationsListOutput>(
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
