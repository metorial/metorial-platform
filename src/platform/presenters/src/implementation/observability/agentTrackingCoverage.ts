import { v } from '@lowerdeck/validation';
import { maxCoverageGaps } from '@metorial/module-agent-tracking-query';
import { Presenter } from '@metorial/presenter';
import { agentTrackingCoverageType } from '../../types';
import { agentTrackingRangeSchema, presentAgentTrackingRange } from './agentTrackingCommon';

let withheld = '`null` when withheld, see `min_group_users`.';

let count = (name: string, description: string) =>
  v.nullable(v.number({ name, description: `${description} ${withheld}` }));

let trackedCount = (name: string, description: string, alsoWhileHidden = false) =>
  v.nullable(
    v.number({
      name,
      description: `${description} \`null\` if untracked or withheld${alsoWhileHidden ? ', and while individuals are hidden' : ''}.`
    })
  );

export let v1AgentTrackingCoveragePresenter = Presenter.create(agentTrackingCoverageType)
  .presenter(async ({ coverage }) => ({
    object: 'agent_tracking.coverage' as const,

    range: presentAgentTrackingRange(coverage.range),
    detection_enabled: coverage.detectionEnabled,
    individuals_hidden: coverage.individualsHidden,
    min_group_users: coverage.minGroupUsers,
    usage_capped: coverage.usageCapped,

    summary: {
      tracked_members: coverage.summary.trackedMembers,
      covered_members: coverage.summary.coveredMembers,
      members_with_gaps: coverage.summary.membersWithGaps,
      reporting_without_detection: coverage.summary.reportingWithoutDetection
    },

    tools: coverage.tools.map(tool => ({
      key: tool.toolKey,
      name: tool.name,
      client_family: tool.clientFamily,
      members: tool.members,
      sending_members: tool.sendingMembers,
      covered_members: tool.coveredMembers,
      gaps: tool.gaps,
      reporting_without_detection: tool.reportingWithoutDetection,
      last_reported_on: tool.lastReportedOn
    })),

    gaps: coverage.gaps
      ? {
          items: coverage.gaps.items.map(gap => ({
            tool_key: gap.toolKey,
            tool_name: gap.toolName,
            member: { id: gap.member.id, name: gap.member.name, email: gap.member.email },
            devices: gap.devices.map(device => ({ id: device.id, name: device.name })),
            last_detected_at: gap.lastDetectedAt
          })),
          total: coverage.gaps.total,
          truncated: coverage.gaps.truncated
        }
      : null
  }))
  .schema(
    v.object({
      object: v.literal('agent_tracking.coverage', {
        description: 'String representing the object’s type.'
      }),

      range: agentTrackingRangeSchema,
      detection_enabled: v.boolean({
        name: 'detection_enabled',
        description:
          '`true` when AI tool detection is on for the instance. While it is off nothing is detected, so every member who reports usage counts under `reporting_without_detection`.'
      }),
      individuals_hidden: v.boolean({
        name: 'individuals_hidden',
        description:
          '`true` when the organization hides individual data in agent usage. Then each tool has only `members` and `sending_members`, the summary and `gaps` are `null`, and counts below `min_group_users` are `null`.'
      }),
      min_group_users: v.nullable(
        v.number({
          name: 'min_group_users',
          description:
            'While individuals are hidden, a tool or the summary with a nonzero count below this many members has all its counts withheld as `null`. `null` while individuals are shown.'
        })
      ),
      usage_capped: v.boolean({
        name: 'usage_capped',
        description:
          '`true` when more members reported usage from one tool than are read. Covered counts are then lower bounds, and some members listed in `gaps` may report usage.'
      }),

      summary: v.object(
        {
          tracked_members: count(
            'tracked_members',
            'Members with at least one tool that agent usage tracks detected on their devices.'
          ),
          covered_members: count(
            'covered_members',
            'Of `tracked_members`, those with usage in the range from every tracked tool they have detected.'
          ),
          members_with_gaps: count(
            'members_with_gaps',
            'Of `tracked_members`, the members with at least one detected tool that sent no usage in the range.'
          ),
          reporting_without_detection: count(
            'reporting_without_detection',
            'Members who sent usage from a tool they do not have detected, plus usage matched to no member.'
          )
        },
        {
          name: 'summary',
          description: 'How many members with a detected AI tool also send its usage.'
        }
      ),

      tools: v.array(
        v.object({
          key: v.string({
            name: 'key',
            description: 'Agent registry ID of the tool, as AI tool detection reports it.',
            examples: ['claude-code']
          }),
          name: v.string({ name: 'name', description: 'Display name.' }),
          client_family: v.nullable(
            v.string({
              name: 'client_family',
              description:
                'Client family of the tool, as the spend filters take it. `null` for a tool that agent usage cannot track.',
              examples: ['claude_code']
            })
          ),
          members: count('members', 'Members with the tool detected on one of their devices.'),
          sending_members: trackedCount(
            'sending_members',
            'Members with usage from the tool in the range, whether or not they have it detected.'
          ),
          covered_members: trackedCount(
            'covered_members',
            'Of `members`, those with usage from the tool in the range, from any device or ingestion key.',
            true
          ),
          gaps: trackedCount(
            'gaps',
            'Of `members`, those with no usage from the tool in the range.',
            true
          ),
          reporting_without_detection: trackedCount(
            'reporting_without_detection',
            'Members with usage from the tool who do not have it detected, such as from a server key, plus usage matched to no member.',
            true
          ),
          last_reported_on: v.nullable(
            v.string({
              name: 'last_reported_on',
              description: `The last day in \`range.time_zone\` with usage from the tool, as YYYY-MM-DD. \`null\` when none arrived in the range. ${withheld}`,
              examples: ['2026-11-30']
            })
          )
        }),
        {
          name: 'tools',
          description:
            'Every tool detected on a device or reporting usage, trackable tools first, then by members.'
        }
      ),

      gaps: v.nullable(
        v.object({
          items: v.array(
            v.object({
              tool_key: v.string({
                name: 'tool_key',
                description: 'Agent registry ID of the detected tool.',
                examples: ['claude-code']
              }),
              tool_name: v.string({
                name: 'tool_name',
                description: 'Display name of the detected tool.'
              }),
              member: v.object(
                {
                  id: v.string({
                    name: 'id',
                    description: 'Unique ID.',
                    examples: ['cng_0mhNnEqM7XQb3vXq8gD2']
                  }),
                  name: v.string({ name: 'name', description: 'Display name.' }),
                  email: v.string({
                    name: 'email',
                    description: 'Primary email address of the member.'
                  })
                },
                { name: 'member', description: 'Member the tool was detected for.' }
              ),
              devices: v.array(
                v.object({
                  id: v.string({
                    name: 'id',
                    description: 'Unique ID.',
                    examples: ['codv_0mhNnEqM7XQb3vXq8gD2']
                  }),
                  name: v.string({ name: 'name', description: 'Display name.' })
                }),
                {
                  name: 'devices',
                  description: 'Devices of the member the tool was detected on.'
                }
              ),
              last_detected_at: v.date({
                name: 'last_detected_at',
                description: 'When detection last found the tool on one of these devices.'
              })
            }),
            {
              name: 'items',
              description: `One entry per member and tool, most recently detected first, at most ${maxCoverageGaps}.`
            }
          ),
          total: v.number({
            name: 'total',
            description: 'All members and tools with no usage in the range, listed or not.'
          }),
          truncated: v.boolean({
            name: 'truncated',
            description: '`true` when `total` is more than are listed.'
          })
        }),
        {
          name: 'gaps',
          description:
            'Members with a detected tool that agent usage tracks and no usage from it in the range. `null` when `individuals_hidden` is `true`.'
        }
      )
    })
  )
  .build();
