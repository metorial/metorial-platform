import { Service } from '@lowerdeck/service';
import { db, type Instance, type Organization, type Project } from '@metorial/db';
import { agentName } from '@metorial/module-agent-tracking-sync';
import {
  consumerDeviceDetectionService,
  consumerDeviceSettingsService,
  visibleDetectionWhere
} from '@metorial/module-consumer-core';
import {
  buildCoverage,
  buildPrivateToolReporting,
  buildToolReporting,
  maxCoverageGaps,
  trackableServiceFamilies,
  type DetectedPair
} from '../lib/coverage';
import { unique } from '../lib/entities';
import { resolveConsumerRefs } from '../lib/members';
import { countOf } from '../lib/money';
import { loadPrivacy } from '../lib/privacy';
import {
  assertPrivateRead,
  emptyPrivateRange,
  privateRange,
  privateTimeZone
} from '../lib/privateSpend';
import {
  coverageFamilyMembersQuery,
  coverageLastDaysQuery,
  coverageMembersQuery,
  memberCountColumn
} from '../lib/queries';
import {
  calendarDateIn,
  calendarDateKey,
  defaultRangePreset,
  normalizeRange,
  rangeCacheKey,
  resolveRange,
  type RangeInput,
  type ResolvedRange
} from '../lib/range';
import { cachedRead, runUsageQueries, type ReadScope } from '../lib/scope';
import { anyTruncated } from '../lib/tools';
import type { AgentTrackingCoverage, AgentTrackingCoverageGap } from '../lib/types';

class AgentTrackingCoverageServiceImpl {
  async getCoverage(
    d: ReadScope & { organization: Organization; project: Project; range: RangeInput }
  ): Promise<AgentTrackingCoverage> {
    let privacy = await loadPrivacy(d);
    let hidden = privacy.hideIndividuals;
    if (hidden) assertPrivateRead({ range: d.range, filters: {} });

    let now = new Date();
    let preset = d.range.preset ?? defaultRangePreset;
    let range = hidden ? null : normalizeRange(d.range);
    let resolved = range ? resolveRange(range, now) : privateRange(preset, now);
    let shownRange = resolved ?? emptyPrivateRange(preset, now);

    let [detectionEnabled, reported] = await Promise.all([
      consumerDeviceSettingsService.isAiToolDetectionActive(d),
      resolved
        ? cachedRead({
            scope: d,
            read: hidden ? 'coverage.members.private' : 'coverage.members',
            input: range
              ? { range: rangeCacheKey(range, now) }
              : { preset, today: calendarDateKey(calendarDateIn(now, privateTimeZone)) },
            load: () =>
              hidden
                ? this.loadPrivateReporting({ scope: d, range: resolved })
                : this.loadReporting({ scope: d, range: resolved })
          })
        : { tools: [], capped: false }
    ]);

    let pairs =
      detectionEnabled && resolved
        ? await consumerDeviceDetectionService.listDetectedToolsByConsumer({
            instance: d.instance,
            before: shownRange.to
          })
        : [];
    let coverage = buildCoverage({ pairs, reporting: reported.tools, privacy });

    return {
      range: shownRange,
      detectionEnabled,
      individualsHidden: privacy.hideIndividuals,
      minGroupUsers: privacy.hideIndividuals ? privacy.minGroupUsers : null,
      usageCapped: reported.capped,
      summary: coverage.summary,
      tools: coverage.tools,
      gaps: privacy.hideIndividuals
        ? null
        : {
            items: await this.loadGaps({
              instance: d.instance,
              before: shownRange.to,
              pairs: coverage.gapPairs.slice(0, maxCoverageGaps)
            }),
            total: coverage.gapPairs.length,
            truncated: coverage.gapPairs.length > maxCoverageGaps
          }
    };
  }

  private async loadPrivateReporting(d: { scope: ReadScope; range: ResolvedRange }) {
    let [members] = await runUsageQueries(d.scope, [
      coverageFamilyMembersQuery(d.range, trackableServiceFamilies)
    ]);

    return {
      tools: buildPrivateToolReporting(
        (members?.rows ?? []).map(row => ({
          family: row['client.family'],
          members: countOf(row[memberCountColumn])
        }))
      ),
      capped: anyTruncated(members ? [members] : [])
    };
  }

  private async loadReporting(d: { scope: ReadScope; range: ResolvedRange }) {
    let [lastDays, ...members] = await runUsageQueries(d.scope, [
      coverageLastDaysQuery(d.range, trackableServiceFamilies),
      ...trackableServiceFamilies.map(family => coverageMembersQuery(d.range, family))
    ]);

    let userIds = members.map(result =>
      unique((result?.rows ?? []).map(row => (typeof row.user == 'string' ? row.user : null)))
    );
    let consumerIds = await resolveConsumerRefs({
      organizationId: d.scope.organization.id,
      ids: unique(userIds.flat())
    });

    return {
      tools: buildToolReporting({
        members: trackableServiceFamilies.map((serviceFamily, index) => ({
          serviceFamily,
          userIds: userIds[index]!
        })),
        lastDays: (lastDays?.rows ?? []).map(row => ({
          family: row['client.family'],
          day: row['time.day']
        })),
        consumerIds
      }),
      capped: anyTruncated(members.flatMap(result => (result ? [result] : [])))
    };
  }

  private async loadGaps(d: {
    instance: Pick<Instance, 'oid'>;
    before: Date;
    pairs: DetectedPair[];
  }): Promise<AgentTrackingCoverageGap[]> {
    if (!d.pairs.length) return [];

    let detections = await db.consumerDeviceDetection.findMany({
      where: {
        AND: [
          { instanceOid: d.instance.oid, ...visibleDetectionWhere({ excludeStale: true }) },
          {
            toolKey: { in: unique(d.pairs.map(pair => pair.toolKey)) },
            firstSeenAt: { lt: d.before },
            consumerDevice: {
              consumerProfile: {
                status: 'active',
                consumer: { id: { in: unique(d.pairs.map(pair => pair.consumerId)) } }
              }
            }
          }
        ]
      },
      select: {
        toolKey: true,
        consumerDevice: {
          select: {
            id: true,
            name: true,
            consumerProfile: {
              select: { consumer: { select: { id: true, name: true, email: true } } }
            }
          }
        }
      },
      orderBy: { lastSeenAt: 'desc' }
    });

    return d.pairs.flatMap(pair => {
      let found = detections.filter(
        detection =>
          detection.toolKey == pair.toolKey &&
          detection.consumerDevice.consumerProfile.consumer.id == pair.consumerId
      );
      let consumer = found[0]?.consumerDevice.consumerProfile.consumer;
      if (!consumer) return [];

      return [
        {
          toolKey: pair.toolKey,
          toolName: agentName(pair.toolKey),
          member: { id: consumer.id, name: consumer.name, email: consumer.email },
          devices: found.map(detection => ({
            id: detection.consumerDevice.id,
            name: detection.consumerDevice.name
          })),
          lastDetectedAt: pair.lastSeenAt
        }
      ];
    });
  }
}

export let agentTrackingCoverageService = Service.create(
  'agentTrackingCoverageService',
  () => new AgentTrackingCoverageServiceImpl()
).build();
