import { describe, expect, it } from 'vitest';
import {
  coverageEmptyText,
  coverageSetupClient,
  coveredShare,
  formatReportedDay,
  formatShare,
  gapsEmptyText,
  withheldText
} from './coverageSummary';

describe('coverage summary', () => {
  it('sends each tool to the setup tab that covers it', () => {
    expect(coverageSetupClient('claude-code')).toBe('claude-code');
    expect(coverageSetupClient('codex')).toBe('codex');
    expect(coverageSetupClient('cursor')).toBe('other');
    expect(coverageSetupClient('github-copilot')).toBe('other');
  });

  it('shares the members who are covered', () => {
    expect(coveredShare({ trackedMembers: 4, coveredMembers: 3 })).toBe(0.75);
    expect(coveredShare({ trackedMembers: 3, coveredMembers: 0 })).toBe(0);
    expect(coveredShare({ trackedMembers: 0, coveredMembers: 0 })).toBeNull();
    expect(coveredShare({ trackedMembers: null, coveredMembers: null })).toBeNull();
    expect(formatShare(0.756)).toBe('76%');
    expect(formatShare(null)).toBe('—');
  });

  it('shows the reported day as the calendar day the API returned', () => {
    expect(formatReportedDay('2026-11-30')).toBe('Nov 30, 2026');
    expect(formatReportedDay('2026-01-01')).toBe('Jan 1, 2026');
  });

  it('says why a count is withheld', () => {
    expect(withheldText(5)).toContain('under 5 members');
    expect(withheldText(null)).toContain('under the minimum');
  });

  it('explains an empty report by whether detection is on', () => {
    expect(coverageEmptyText({ detectionEnabled: false })).toContain('detection is off');
    expect(coverageEmptyText({ detectionEnabled: true })).toContain('has not found');
  });

  it('explains an empty gap list by whether anything trackable was detected', () => {
    expect(gapsEmptyText({ trackedMembers: 2 })).toContain('sent usage');
    expect(gapsEmptyText({ trackedMembers: 0 })).toContain('detected on a device');
  });
});
