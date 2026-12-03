import {
  agentIdOfClientFamily,
  agentName,
  clientFamilyKeys,
  clientFamilyOfAgent,
  toServiceFamily
} from '@metorial/module-agent-tracking-sync';
import { unique } from './entities';
import type { AgentTrackingCoverageTool } from './types';

export let maxCoverageGaps = 100;

export let trackableServiceFamilies = clientFamilyKeys.map(toServiceFamily);

export type DetectedPair = { consumerId: string; toolKey: string; lastSeenAt: Date };

export type ToolReporting = {
  toolKey: string;
  consumerIds: string[];
  unmatchedUserIds: string[];
  sendingMembers: number;
  lastReportedOn: string | null;
};

type CoveragePrivacy = { hideIndividuals: boolean; minGroupUsers: number };

let isString = (value: unknown): value is string => typeof value == 'string';

export let buildToolReporting = (d: {
  members: { serviceFamily: string; userIds: string[] }[];
  lastDays: { family: unknown; day: unknown }[];
  consumerIds: Map<string, string>;
}): ToolReporting[] => {
  let lastDays = new Map<string, string>();
  for (let row of d.lastDays) {
    let toolKey = isString(row.family) ? agentIdOfClientFamily(row.family) : null;
    if (!toolKey || !isString(row.day)) continue;

    let day = row.day.slice(0, 10);
    if (day > (lastDays.get(toolKey) ?? '')) lastDays.set(toolKey, day);
  }

  return d.members
    .flatMap(({ serviceFamily, userIds }) => {
      let toolKey = agentIdOfClientFamily(serviceFamily);
      if (!toolKey || (!userIds.length && !lastDays.has(toolKey))) return [];

      let consumerIds = unique(userIds.flatMap(id => d.consumerIds.get(id) ?? []));
      let unmatchedUserIds = unique(userIds.filter(id => !d.consumerIds.has(id)));

      return [
        {
          toolKey,
          consumerIds,
          unmatchedUserIds,
          sendingMembers: consumerIds.length + unmatchedUserIds.length,
          lastReportedOn: lastDays.get(toolKey) ?? null
        }
      ];
    })
    .sort((a, b) => a.toolKey.localeCompare(b.toolKey));
};

// While individuals are hidden the service only gives a distinct member count per family.
export let buildPrivateToolReporting = (rows: { family: unknown; members: unknown }[]) =>
  rows
    .flatMap((row): ToolReporting[] => {
      let toolKey = isString(row.family) ? agentIdOfClientFamily(row.family) : null;
      let members = typeof row.members == 'number' ? row.members : 0;
      if (!toolKey || !members) return [];

      return [
        {
          toolKey,
          consumerIds: [],
          unmatchedUserIds: [],
          sendingMembers: members,
          lastReportedOn: null
        }
      ];
    })
    .sort((a, b) => a.toolKey.localeCompare(b.toolKey));

// Below the minimum group size a count could point at one person, so the whole group is withheld.
let isWithheld = (counts: Record<string, number | null>, privacy: CoveragePrivacy) =>
  privacy.hideIndividuals &&
  Object.values(counts).some(
    count => count !== null && count > 0 && count < privacy.minGroupUsers
  );

let nulled = <T extends Record<string, unknown>>(counts: T) =>
  Object.fromEntries(Object.keys(counts).map(key => [key, null])) as {
    [K in keyof T]: null;
  };

export let buildCoverage = (d: {
  pairs: DetectedPair[];
  reporting: ToolReporting[];
  privacy: CoveragePrivacy;
}) => {
  let reporting = new Map(
    d.reporting.map(tool => [tool.toolKey, { ...tool, consumers: new Set(tool.consumerIds) }])
  );
  let detected = new Map<string, Set<string>>();
  for (let pair of d.pairs) {
    let members = detected.get(pair.toolKey) ?? new Set<string>();
    members.add(pair.consumerId);
    detected.set(pair.toolKey, members);
  }

  let isCovered = (pair: Pick<DetectedPair, 'consumerId' | 'toolKey'>) =>
    !!reporting.get(pair.toolKey)?.consumers.has(pair.consumerId);

  let toolKeys = [...new Set([...detected.keys(), ...reporting.keys()])];
  let hidden = d.privacy.hideIndividuals;

  let tools: AgentTrackingCoverageTool[] = toolKeys
    .map(toolKey => {
      let clientFamily = clientFamilyOfAgent(toolKey);
      let members = detected.get(toolKey) ?? new Set<string>();
      let tool = reporting.get(toolKey);
      let covered =
        clientFamily && !hidden
          ? [...members].filter(consumerId => isCovered({ consumerId, toolKey })).length
          : null;

      let counts = {
        members: members.size,
        sendingMembers: clientFamily ? (tool?.sendingMembers ?? 0) : null,
        coveredMembers: covered,
        gaps: covered === null ? null : members.size - covered,
        reportingWithoutDetection:
          clientFamily && !hidden
            ? (tool?.consumerIds.filter(id => !members.has(id)).length ?? 0) +
              (tool?.unmatchedUserIds.length ?? 0)
            : null
      };
      let withheld = isWithheld(counts, d.privacy);

      return {
        toolKey,
        name: agentName(toolKey),
        clientFamily,
        ...(withheld ? nulled(counts) : counts),
        lastReportedOn: withheld ? null : (tool?.lastReportedOn ?? null)
      };
    })
    .sort(
      (a, b) =>
        Number(!!b.clientFamily) - Number(!!a.clientFamily) ||
        (b.members ?? 0) - (a.members ?? 0) ||
        a.name.localeCompare(b.name)
    );

  let trackedPairs = d.pairs.filter(pair => clientFamilyOfAgent(pair.toolKey));
  let gapPairs = trackedPairs
    .filter(pair => !hidden && !isCovered(pair))
    .sort(
      (a, b) =>
        b.lastSeenAt.getTime() - a.lastSeenAt.getTime() ||
        a.consumerId.localeCompare(b.consumerId) ||
        a.toolKey.localeCompare(b.toolKey)
    );

  let trackedMembers = new Set(trackedPairs.map(pair => pair.consumerId));
  let membersWithGaps = new Set(gapPairs.map(pair => pair.consumerId));
  let withoutDetection = new Set(
    d.reporting.flatMap(tool => [
      ...tool.consumerIds.filter(id => !detected.get(tool.toolKey)?.has(id)),
      ...tool.unmatchedUserIds.map(id => `user:${id}`)
    ])
  );

  let summary = {
    trackedMembers: trackedMembers.size,
    coveredMembers: trackedMembers.size - membersWithGaps.size,
    membersWithGaps: membersWithGaps.size,
    reportingWithoutDetection: withoutDetection.size
  };

  return {
    tools,
    summary: hidden ? nulled(summary) : summary,
    gapPairs
  };
};
