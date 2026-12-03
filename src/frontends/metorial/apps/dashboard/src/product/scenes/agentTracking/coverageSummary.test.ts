import { describe, expect, it } from 'vitest';
import {
  coverageEmptyText,
  coverageSetupClient,
  coverageView,
  formatReportedDay,
  gapsShownText,
  gapsTitle
} from './coverageSummary';

let summary = (trackedMembers: number | null, coveredMembers: number | null) => ({
  trackedMembers,
  coveredMembers,
  membersWithGaps:
    trackedMembers === null || coveredMembers === null ? null : trackedMembers - coveredMembers
});

describe('coverage summary', () => {
  it('splits members with an installed tool into sending and not sending', () => {
    expect(
      coverageView({
        detectionEnabled: true,
        individualsHidden: false,
        summary: summary(20, 16)
      })
    ).toEqual({
      kind: 'members',
      installed: 20,
      sending: 16,
      notSending: 4
    });
    expect(
      coverageView({
        detectionEnabled: true,
        individualsHidden: false,
        summary: summary(20, 20)
      })
    ).toEqual({
      kind: 'members',
      installed: 20,
      sending: 20,
      notSending: 0
    });
  });

  it('has nothing to compare while no tool is found or detection is off', () => {
    expect(
      coverageView({
        detectionEnabled: true,
        individualsHidden: false,
        summary: summary(0, 0)
      })
    ).toEqual({
      kind: 'no_detections'
    });
    expect(
      coverageView({
        detectionEnabled: false,
        individualsHidden: false,
        summary: summary(0, 0)
      })
    ).toEqual({
      kind: 'detection_off'
    });
    expect(coverageEmptyText('no_detections')).toBe(
      'No device runs Metorial Desktop with an AI tool yet.'
    );
    expect(coverageEmptyText('detection_off')).toBe('AI tool detection is off.');
  });

  it('compares no members while individuals are hidden', () => {
    expect(
      coverageView({
        detectionEnabled: true,
        individualsHidden: true,
        summary: summary(null, null)
      })
    ).toEqual({ kind: 'hidden' });
    expect(
      coverageView({
        detectionEnabled: true,
        individualsHidden: true,
        summary: summary(20, 16)
      })
    ).toEqual({ kind: 'hidden' });
    expect(
      coverageView({
        detectionEnabled: false,
        individualsHidden: true,
        summary: summary(null, null)
      })
    ).toEqual({ kind: 'detection_off' });
  });

  it('counts the list in its title and says when it is cut', () => {
    expect(gapsTitle(4)).toBe('Not Sending Usage · 4');
    expect(gapsTitle(1250)).toBe('Not Sending Usage · 1,250');
    expect(gapsShownText(100, 1250)).toBe(
      'Showing 100 of 1,250, most recently detected first.'
    );
  });

  it('sends each tool to the setup tab that covers it', () => {
    expect(coverageSetupClient('claude-code')).toBe('claude-code');
    expect(coverageSetupClient('codex')).toBe('codex');
    expect(coverageSetupClient('cursor')).toBe('other');
    expect(coverageSetupClient('github-copilot')).toBe('other');
  });

  it('shows the reported day as the calendar day the API returned', () => {
    expect(formatReportedDay('2026-11-30')).toBe('Nov 30, 2026');
    expect(formatReportedDay('2026-01-01')).toBe('Jan 1, 2026');
  });
});
