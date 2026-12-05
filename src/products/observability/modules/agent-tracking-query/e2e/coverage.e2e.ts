import {
  eventually,
  expectServiceError,
  uniqueEmail,
  useOrganization,
  type BootstrappedOrganization
} from '@metorial/e2e';
import { claudeRequest, ingestFirstUsage } from '@metorial/agent-tracking-e2e';
import { loadOrganizationFixture } from '@metorial/e2e/db';
import { agentTrackingSettingsService } from '@metorial/module-agent-tracking-sync';
import { consumerDeviceSettingsService } from '@metorial/module-consumer-core';
import { describe, expect, it } from 'vitest';
import { agentTrackingCoverageService } from '../src';
import { readScope } from './_fixtures';

let setHideIndividuals = async (org: BootstrappedOrganization, hideIndividuals: boolean) => {
  let fixture = await loadOrganizationFixture(org.ids);
  await agentTrackingSettingsService.updateOrganizationSettings({
    organization: fixture.organization,
    auditScope: fixture.auditScope,
    input: { privacy: { hideIndividuals } }
  });
};

let enableDetection = async (org: BootstrappedOrganization) => {
  let fixture = await loadOrganizationFixture(org.ids);
  await consumerDeviceSettingsService.updateSettings({
    organization: fixture.organization,
    project: fixture.project,
    actor: { isHuman: true },
    instance: fixture.instance,
    auditScope: fixture.auditScope,
    input: { privacyNoticeAccepted: true, aiToolDetectionEnabled: true }
  });
};

describe('module-agent-tracking-query coverage', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();
  let privacyOrg = useOrganization();

  it('reports detection as off and nothing detected for a new instance', async () => {
    let scope = await readScope(org);

    let coverage = await agentTrackingCoverageService.getCoverage({
      ...scope,
      range: { preset: 'last_7_days', timeZone: 'Europe/Berlin' }
    });

    expect(coverage).toMatchObject({
      detectionEnabled: false,
      individualsHidden: false,
      minGroupUsers: null,
      usageCapped: false,
      range: { preset: 'last_7_days', timeZone: 'Europe/Berlin' },
      summary: { trackedMembers: 0, coveredMembers: 0, membersWithGaps: 0 },
      gaps: { items: [], total: 0, truncated: false }
    });
    expect(coverage.range.to.getTime()).toBeGreaterThan(coverage.range.from.getTime());
    expect(coverage.tools.every(tool => tool.members == 0)).toBe(true);
  });

  it('follows the detection setting of the instance', async () => {
    await enableDetection(org);

    let coverage = await agentTrackingCoverageService.getCoverage({
      ...(await readScope(org)),
      range: {}
    });

    expect(coverage.detectionEnabled).toBe(true);
    expect(coverage.range.preset).toBe('last_30_days');
  });

  it('counts usage only for the organization it belongs to', async () => {
    await ingestFirstUsage(otherOrg, [claudeRequest({ email: uniqueEmail('coverage') })]);
    let otherScope = await readScope(otherOrg);

    await eventually(
      async () => {
        let coverage = await agentTrackingCoverageService.getCoverage({
          ...otherScope,
          range: {}
        });
        let claudeCode = coverage.tools.find(tool => tool.toolKey == 'claude-code');
        expect(claudeCode?.reportingWithoutDetection).toBeGreaterThanOrEqual(1);
        expect(claudeCode?.lastReportedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      },
      { timeoutMs: 150_000, intervalMs: 5_000 }
    );

    let coverage = await agentTrackingCoverageService.getCoverage({
      ...(await readScope(org)),
      range: {}
    });
    expect(coverage.tools.find(tool => tool.toolKey == 'claude-code')).toBeUndefined();
    expect(coverage.summary.reportingWithoutDetection).toBe(0);
  }, 240_000);

  it('gives only withheld or large counts and refuses short ranges while individuals are hidden', async () => {
    await enableDetection(privacyOrg);
    let scope = await readScope(privacyOrg);

    await ingestFirstUsage(privacyOrg, [
      claudeRequest({
        email: uniqueEmail('coverage'),
        at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      })
    ]);

    let claudeCodeOf = (
      coverage: Awaited<ReturnType<typeof agentTrackingCoverageService.getCoverage>>
    ) => coverage.tools.find(tool => tool.toolKey == 'claude-code');

    await eventually(
      async () => {
        let coverage = await agentTrackingCoverageService.getCoverage({ ...scope, range: {} });
        expect(claudeCodeOf(coverage)?.reportingWithoutDetection).toBeGreaterThanOrEqual(1);
      },
      { timeoutMs: 150_000, intervalMs: 5_000 }
    );

    await setHideIndividuals(privacyOrg, true);
    let hidden = await eventually(
      async () => {
        let coverage = await agentTrackingCoverageService.getCoverage({ ...scope, range: {} });
        expect(claudeCodeOf(coverage)).toBeUndefined();
        return coverage;
      },
      { timeoutMs: 150_000, intervalMs: 5_000 }
    );
    expect(hidden).toMatchObject({ individualsHidden: true, minGroupUsers: 5, gaps: null });
    expect(hidden.summary).toEqual({
      trackedMembers: null,
      coveredMembers: null,
      membersWithGaps: null,
      reportingWithoutDetection: null
    });
    expect(hidden.range.timeZone).toBe('UTC');
    for (let range of [
      { preset: 'today' as const },
      { from: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), to: new Date() }
    ]) {
      await expectServiceError(
        agentTrackingCoverageService.getCoverage({ ...scope, range }),
        'agent_tracking_individuals_hidden'
      );
    }

    await setHideIndividuals(privacyOrg, false);
    let shown = await agentTrackingCoverageService.getCoverage({ ...scope, range: {} });
    expect(shown).toMatchObject({
      individualsHidden: false,
      minGroupUsers: null,
      gaps: { items: [], total: 0, truncated: false }
    });
  }, 360_000);
});
