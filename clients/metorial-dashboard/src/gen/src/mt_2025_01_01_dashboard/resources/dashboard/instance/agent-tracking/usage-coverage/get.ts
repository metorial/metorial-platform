import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAgentTrackingUsageCoverageGetOutput = {
  object: 'agent_tracking.coverage';
  range: { preset: string | null; from: Date; to: Date; timeZone: string };
  detectionEnabled: boolean;
  individualsHidden: boolean;
  minGroupUsers: number | null;
  usageCapped: boolean;
  summary: {
    trackedMembers: number | null;
    coveredMembers: number | null;
    membersWithGaps: number | null;
    reportingWithoutDetection: number | null;
  };
  tools: {
    key: string;
    name: string;
    clientFamily: string | null;
    members: number | null;
    sendingMembers: number | null;
    coveredMembers: number | null;
    gaps: number | null;
    reportingWithoutDetection: number | null;
    lastReportedOn: string | null;
  }[];
  gaps: {
    items: {
      toolKey: string;
      toolName: string;
      member: { id: string; name: string; email: string };
      devices: { id: string; name: string }[];
      lastDetectedAt: Date;
    }[];
    total: number;
    truncated: boolean;
  } | null;
};

export let mapDashboardInstanceAgentTrackingUsageCoverageGetOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAgentTrackingUsageCoverageGetOutput>(
    [
      ['range', 0, [1, [['from', 0, 4], ['to', 0, 4], 'time_zone']]],
      'detection_enabled',
      'individuals_hidden',
      'min_group_users',
      'usage_capped',
      [
        'summary',
        0,
        [
          1,
          [
            'tracked_members',
            'covered_members',
            'members_with_gaps',
            'reporting_without_detection'
          ]
        ]
      ],
      [
        'tools',
        0,
        [
          2,
          [
            1,
            [
              'client_family',
              'sending_members',
              'covered_members',
              'reporting_without_detection',
              'last_reported_on'
            ]
          ]
        ]
      ],
      ['gaps', 0, [1, [['items', 0, [2, [1, ['tool_key', 'tool_name', 'last_detected_at']]]]]]]
    ],
    1
  );

export type DashboardInstanceAgentTrackingUsageCoverageGetQuery = {
  range?:
    'today' | 'last_7_days' | 'last_30_days' | 'month_to_date' | 'last_month' | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  timeZone?: string | undefined;
};

export let mapDashboardInstanceAgentTrackingUsageCoverageGetQuery =
  /* @__PURE__ */ mapObject<DashboardInstanceAgentTrackingUsageCoverageGetQuery>([
    ['from', 0, 4],
    ['to', 0, 4],
    'time_zone'
  ]);
