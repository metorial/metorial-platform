import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildCoverage,
  buildPrivateToolReporting,
  buildToolReporting,
  trackableServiceFamilies,
  type DetectedPair
} from '../src/lib/coverage';
import { agentTrackingCoverageService } from '../src/services/agentTrackingCoverage';
import {
  consumerCoreModule,
  detection,
  privacy,
  rejection,
  resetMocks,
  rpc,
  scope
} from './_mocks';

let shown = { hideIndividuals: false, minGroupUsers: 5 };

let pair = (consumerId: string, toolKey: string, at = '2026-11-20T10:00:00.000Z') => ({
  consumerId,
  toolKey,
  lastSeenAt: new Date(at)
});

let reporting = (toolKey: string, consumerIds: string[], unmatchedUserIds: string[] = []) => ({
  toolKey,
  consumerIds,
  unmatchedUserIds,
  sendingMembers: consumerIds.length + unmatchedUserIds.length,
  lastReportedOn: '2026-11-21'
});

describe('coverage join', () => {
  it('reads usage of exactly the families agent tracking has a registry agent for', () => {
    expect(trackableServiceFamilies).toEqual([
      'claude-code',
      'codex',
      'cursor',
      'opencode',
      'antigravity',
      'copilot'
    ]);
  });

  it('maps usage per member and client family to consumers and registry agents', () => {
    let tools = buildToolReporting({
      members: [
        { serviceFamily: 'claude-code', userIds: ['aten_a', 'aten_b', 'aten_key'] },
        { serviceFamily: 'copilot', userIds: ['aten_a'] },
        { serviceFamily: 'codex', userIds: [] }
      ],
      lastDays: [
        { family: 'claude-code', day: '2026-11-03' },
        { family: 'claude-code', day: '2026-11-30' },
        { family: 'copilot', day: '2026-11-12T00:00:00.000Z' },
        { family: 'generic', day: '2026-11-30' }
      ],
      consumerIds: new Map([
        ['aten_a', 'cng_a'],
        ['aten_b', 'cng_b']
      ])
    });

    expect(tools).toEqual([
      {
        toolKey: 'claude-code',
        consumerIds: ['cng_a', 'cng_b'],
        unmatchedUserIds: ['aten_key'],
        sendingMembers: 3,
        lastReportedOn: '2026-11-30'
      },
      {
        toolKey: 'github-copilot',
        consumerIds: ['cng_a'],
        unmatchedUserIds: [],
        sendingMembers: 1,
        lastReportedOn: '2026-11-12'
      }
    ]);
  });

  it('counts a member reporting through an ingestion key as covered, whatever device they use', () => {
    let coverage = buildCoverage({
      pairs: [pair('cng_a', 'claude-code'), pair('cng_b', 'claude-code')],
      reporting: [reporting('claude-code', ['cng_a'])],
      privacy: shown
    });

    expect(coverage.gapPairs.map(gap => gap.consumerId)).toEqual(['cng_b']);
    expect(coverage.tools[0]).toMatchObject({
      toolKey: 'claude-code',
      members: 2,
      coveredMembers: 1,
      gaps: 1,
      reportingWithoutDetection: 0
    });
  });

  it('reads coverage only from usage inside the range, so a past range lists who sent none then', () => {
    let pairs = [pair('cng_a', 'codex'), pair('cng_b', 'codex')];

    let lastMonth = buildCoverage({ pairs, reporting: [], privacy: shown });
    expect(lastMonth.gapPairs.map(gap => gap.consumerId)).toEqual(['cng_a', 'cng_b']);
    expect(lastMonth.tools[0]).toMatchObject({ coveredMembers: 0, lastReportedOn: null });

    let thisMonth = buildCoverage({
      pairs,
      reporting: [reporting('codex', ['cng_a', 'cng_b'])],
      privacy: shown
    });
    expect(thisMonth.gapPairs).toEqual([]);
    expect(thisMonth.summary).toEqual({
      trackedMembers: 2,
      coveredMembers: 2,
      membersWithGaps: 0,
      reportingWithoutDetection: 0
    });
  });

  it('counts people the same way in the summary, the tools and the gap list', () => {
    let coverage = buildCoverage({
      pairs: [
        pair('cng_a', 'claude-code', '2026-11-20T10:00:00.000Z'),
        pair('cng_a', 'cursor', '2026-11-22T10:00:00.000Z'),
        pair('cng_b', 'claude-code', '2026-11-21T10:00:00.000Z'),
        pair('cng_c', 'chatgpt')
      ],
      reporting: [
        reporting('claude-code', ['cng_a', 'cng_b', 'cng_d'], ['aten_server']),
        reporting('opencode', ['cng_a'])
      ],
      privacy: shown
    });

    expect(coverage.summary).toEqual({
      trackedMembers: 2,
      coveredMembers: 1,
      membersWithGaps: 1,
      reportingWithoutDetection: 3
    });
    expect(coverage.gapPairs).toEqual([pair('cng_a', 'cursor', '2026-11-22T10:00:00.000Z')]);
    expect(coverage.tools.map(tool => [tool.toolKey, tool.members, tool.gaps])).toEqual([
      ['claude-code', 2, 0],
      ['cursor', 1, 1],
      ['opencode', 0, 0],
      ['chatgpt', 1, null]
    ]);
    expect(coverage.tools[0]).toMatchObject({
      coveredMembers: 2,
      reportingWithoutDetection: 2,
      lastReportedOn: '2026-11-21'
    });
    expect(coverage.tools[2]).toMatchObject({ reportingWithoutDetection: 1 });
    expect(coverage.tools[3]).toMatchObject({
      clientFamily: null,
      coveredMembers: null,
      reportingWithoutDetection: null
    });
  });

  it('gives only installed and sending counts per tool while individuals are hidden', () => {
    let pairs: DetectedPair[] = [
      ...['1', '2', '3', '4', '5', '6'].map(id => pair(`cng_${id}`, 'claude-code')),
      pair('cng_1', 'codex'),
      pair('cng_2', 'chatgpt')
    ];
    let hidden = { hideIndividuals: true, minGroupUsers: 5 };

    let coverage = buildCoverage({
      pairs,
      reporting: buildPrivateToolReporting([
        { family: 'claude-code', members: 9 },
        { family: 'codex', members: 2 },
        { family: 'generic', members: 40 }
      ]),
      privacy: hidden
    });

    expect(coverage.tools).toEqual([
      {
        toolKey: 'claude-code',
        name: 'Claude Code',
        clientFamily: 'claude_code',
        members: 6,
        sendingMembers: 9,
        coveredMembers: null,
        gaps: null,
        reportingWithoutDetection: null,
        lastReportedOn: null
      },
      expect.objectContaining({ toolKey: 'codex', members: null, sendingMembers: null }),
      expect.objectContaining({ toolKey: 'chatgpt', members: null, sendingMembers: null })
    ]);
    expect(coverage.summary).toEqual({
      trackedMembers: null,
      coveredMembers: null,
      membersWithGaps: null,
      reportingWithoutDetection: null
    });
    expect(coverage.gapPairs).toEqual([]);
  });
});

describe('agentTrackingCoverageService', () => {
  let detectedBefore = () =>
    consumerCoreModule.consumerDeviceDetectionService.listDetectedToolsByConsumer.mock.calls.map(
      ([input]) => (input as { before: Date }).before.toISOString()
    );

  beforeEach(() => {
    resetMocks();
    rpc.handlers['query:run'] = () => ({ rows: [], meta: {} });
  });

  it('only counts detections first seen before the end of the range', async () => {
    detection.pairs = [pair('cng_a', 'codex')];

    let coverage = await agentTrackingCoverageService.getCoverage({
      ...scope,
      range: { preset: 'last_month', timeZone: 'UTC' }
    } as any);

    expect(detectedBefore()).toEqual([coverage.range.to.toISOString()]);
    expect(coverage.range.to.getTime()).toBeLessThanOrEqual(Date.now());
    expect(coverage.gaps).toMatchObject({ total: 1 });
  });

  it('refuses today and explicit ranges while individuals are hidden, as Spend does', async () => {
    privacy.hideIndividuals = true;

    for (let range of [
      { preset: 'today' as const },
      { from: new Date('2026-11-01T00:00:00.000Z'), to: new Date('2026-11-08T00:00:00.000Z') }
    ]) {
      expect(
        await rejection(agentTrackingCoverageService.getCoverage({ ...scope, range } as any))
      ).toMatchObject({ status: 403, code: 'agent_tracking_individuals_hidden' });
    }
    expect(detectedBefore()).toEqual([]);
  });

  it('counts whole UTC days up to yesterday while individuals are hidden', async () => {
    privacy.hideIndividuals = true;

    let coverage = await agentTrackingCoverageService.getCoverage({
      ...scope,
      range: { preset: 'last_7_days', timeZone: 'Europe/Berlin' }
    } as any);

    let todayUtc = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z');
    expect(coverage.range).toMatchObject({ timeZone: 'UTC', to: todayUtc });
    expect(coverage.gaps).toBeNull();
    expect(detectedBefore()).toEqual([todayUtc.toISOString()]);
  });

  it('reads only distinct member counts per tool while individuals are hidden', async () => {
    privacy.hideIndividuals = true;
    detection.pairs = ['1', '2', '3', '4', '5'].map(id => pair(`cng_${id}`, 'claude-code'));
    rpc.handlers['query:run'] = () => ({
      rows: [{ 'client.family': 'claude-code', members_active: 7 }],
      meta: {}
    });

    let coverage = await agentTrackingCoverageService.getCoverage({
      ...scope,
      range: { preset: 'last_7_days' }
    } as any);

    expect(coverage.tools).toEqual([
      expect.objectContaining({
        toolKey: 'claude-code',
        members: 5,
        sendingMembers: 7,
        coveredMembers: null,
        gaps: null
      })
    ]);
    expect(coverage).toMatchObject({ gaps: null, summary: { trackedMembers: null } });
  });
});
