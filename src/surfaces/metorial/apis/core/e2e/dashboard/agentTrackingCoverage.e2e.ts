import {
  eventually,
  expectAuthMatrix,
  expectError,
  expectOk,
  expectPresented,
  uniqueId,
  useMember,
  useOrganization,
  type BootstrappedOrganization
} from '@metorial/e2e';
import {
  agentTrackingPath,
  agentTrackingSettingsPaths,
  claudeRequest,
  ingestFirstUsage,
  trackedConsumer
} from '@metorial/agent-tracking-e2e';
import { db } from '@metorial/e2e/db';
import { describe, expect, it } from 'vitest';
import { adminOnly, adminOnlyClients } from '../_agentTracking';
import { checkInBody, signInDesktop } from '../consumer/_desktop';
import { createPortal, instancePathFor } from '../consumer/_shared';

let coveragePath = (org: BootstrappedOrganization) =>
  agentTrackingPath(org, '/usage-coverage');

let readCoverage = async (org: BootstrappedOrganization, query: Record<string, string> = {}) =>
  expectPresented(
    expectOk(await org.clients.rest.get(coveragePath(org), { query })),
    'agent_tracking.coverage'
  );

let enableDetection = async (org: BootstrappedOrganization) =>
  expectOk(
    await org.clients.rest.patch(
      instancePathFor(org, 'session', '/consumer-device-settings'),
      {
        privacy_notice_accepted: true,
        ai_tool_detection_enabled: true
      }
    )
  );

let setHideIndividuals = async (org: BootstrappedOrganization, hideIndividuals: boolean) =>
  expectOk(
    await org.clients.rest.patch(agentTrackingSettingsPaths(org.ids).organization, {
      privacy: { hide_individuals: hideIndividuals }
    })
  );

let enrollWithTools = async (org: BootstrappedOrganization, toolKeys: string[]) => {
  let portal = await createPortal(org);
  let desktop = await signInDesktop(org, portal.id);
  let device = expectOk(
    await desktop.client.post('/consumer/devices/check-in', checkInBody())
  );

  expectOk(
    await desktop.client.post(`/consumer/devices/${device.id}/detections`, {
      seq: 1,
      generated_at: new Date().toISOString(),
      catalog_version: 'e2e',
      findings: toolKeys.map(toolKey => ({
        tool_key: toolKey,
        state: 'installed',
        confidence: 'high',
        signal_kinds: ['config_dir']
      }))
    })
  );

  let profile = await db.consumerProfile.findUniqueOrThrow({
    where: { id: desktop.profile.id },
    include: { consumer: true }
  });

  return { device, email: desktop.profile.email as string, consumer: profile.consumer };
};

describe('api-core dashboard: agent tracking coverage', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();
  let privacyOrg = useOrganization();
  let freshOrg = useOrganization();
  let coveredOrg = useOrganization();
  let member = useMember(org);

  it('lets only admins read', async () => {
    await expectAuthMatrix(
      adminOnlyClients(org, member, otherOrg),
      client => client.get(coveragePath(org)),
      adminOnly
    );
  });

  it('validates the range', async () => {
    for (let query of [
      { range: 'last_decade' },
      { from: '2026-11-01T00:00:00.000Z' },
      {
        range: 'last_7_days',
        from: '2026-11-01T00:00:00.000Z',
        to: '2026-11-02T00:00:00.000Z'
      },
      { from: '2026-11-02T00:00:00.000Z', to: '2026-11-01T00:00:00.000Z' },
      { time_zone: 'Mars/Olympus_Mons' }
    ]) {
      expectError(await org.clients.rest.get(coveragePath(org), { query }), 400);
    }
  });

  it('presents an empty report while detection is off', async () => {
    let coverage = await readCoverage(freshOrg, { range: 'last_7_days', time_zone: 'UTC' });

    expect(coverage).toMatchObject({
      detection_enabled: false,
      individuals_hidden: false,
      min_group_users: null,
      usage_capped: false,
      range: { preset: 'last_7_days', time_zone: 'UTC' },
      summary: {
        tracked_members: 0,
        covered_members: 0,
        members_with_gaps: 0,
        reporting_without_detection: 0
      },
      gaps: { items: [], total: 0, truncated: false }
    });
    expect(coverage.tools).toEqual([]);
  });

  it('lists members with a detected tool that sent no usage', async () => {
    await enableDetection(org);
    let { device, email, consumer } = await enrollWithTools(org, ['claude-code', 'chatgpt']);

    let coverage = await readCoverage(org);
    expect(coverage).toMatchObject({ detection_enabled: true, individuals_hidden: false });
    expect(coverage.summary).toMatchObject({
      tracked_members: 1,
      covered_members: 0,
      members_with_gaps: 1
    });

    let tools = Object.fromEntries(coverage.tools.map((tool: any) => [tool.key, tool]));
    expect(tools['claude-code']).toMatchObject({
      name: 'Claude Code',
      client_family: 'claude_code',
      members: 1,
      covered_members: 0,
      gaps: 1,
      last_reported_on: null
    });
    expect(tools['chatgpt']).toMatchObject({
      client_family: null,
      members: 1,
      covered_members: null,
      gaps: null
    });

    expect(coverage.gaps).toMatchObject({ total: 1, truncated: false });
    expect(coverage.gaps.items).toEqual([
      expect.objectContaining({
        tool_key: 'claude-code',
        tool_name: 'Claude Code',
        member: { id: consumer.id, name: consumer.name, email },
        devices: [{ id: device.id, name: 'E2E MacBook' }]
      })
    ]);
  });

  it('never shows another organization’s members', async () => {
    await enableDetection(org);
    await enableDetection(otherOrg);
    let { consumer } = await enrollWithTools(org, ['codex']);

    let coverage = await readCoverage(otherOrg);
    expect(coverage.gaps.items.map((gap: any) => gap.member.id)).not.toContain(consumer.id);
    expect(coverage.summary.tracked_members).toBe(0);
  });

  it('returns no people and no small groups while individuals are hidden', async () => {
    await enableDetection(privacyOrg);
    let { device, email } = await enrollWithTools(privacyOrg, ['cursor']);
    await db.consumerDeviceDetection.updateMany({
      where: { consumerDevice: { id: device.id } },
      data: { firstSeenAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) }
    });

    await setHideIndividuals(privacyOrg, true);
    let hidden = await readCoverage(privacyOrg);
    expect(hidden).toMatchObject({ individuals_hidden: true, min_group_users: 5, gaps: null });
    expect(hidden.summary).toEqual({
      tracked_members: null,
      covered_members: null,
      members_with_gaps: null,
      reporting_without_detection: null
    });
    expect(hidden.tools.find((tool: any) => tool.key == 'cursor')).toMatchObject({
      members: null,
      sending_members: null,
      covered_members: null,
      gaps: null,
      reporting_without_detection: null,
      last_reported_on: null
    });

    expectError(
      await privacyOrg.clients.rest.get(coveragePath(privacyOrg), {
        query: { range: 'today' }
      }),
      403,
      'agent_tracking_individuals_hidden'
    );

    let body = JSON.stringify(hidden);
    expect(body).not.toContain(email);
    expect(body).not.toContain(device.id);

    await setHideIndividuals(privacyOrg, false);
    let shown = await readCoverage(privacyOrg);
    expect(shown).toMatchObject({ individuals_hidden: false, min_group_users: null });
    expect(
      shown.gaps.items.flatMap((gap: any) => gap.devices.map((d: any) => d.id))
    ).toContain(device.id);
  });

  it('counts a member who reports through an ingestion key as covered', async () => {
    await enableDetection(coveredOrg);
    let { consumer, email } = await enrollWithTools(coveredOrg, ['claude-code']);
    await eventually(() => trackedConsumer(coveredOrg.ids, consumer.id), {
      timeoutMs: 60_000,
      intervalMs: 500
    });

    await ingestFirstUsage(coveredOrg, [
      claudeRequest({ email, attributes: { 'user.id': uniqueId('install') } })
    ]);

    await eventually(
      async () => {
        let coverage = await readCoverage(coveredOrg);
        expect(coverage.tools.find((tool: any) => tool.key == 'claude-code')).toMatchObject({
          members: 1,
          sending_members: 1,
          covered_members: 1,
          gaps: 0,
          reporting_without_detection: 0
        });
        expect(coverage.summary).toMatchObject({ covered_members: 1, members_with_gaps: 0 });
        expect(coverage.gaps.items).toEqual([]);
      },
      { timeoutMs: 150_000, intervalMs: 5_000 }
    );
  }, 240_000);
});
