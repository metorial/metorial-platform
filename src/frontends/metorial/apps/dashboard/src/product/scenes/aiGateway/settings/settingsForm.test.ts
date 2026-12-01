import { describe, expect, it } from 'vitest';
import {
  getLoweredRetentions,
  type GatewaySettingsValues,
  retentionItems,
  toSettingsUpdateBody
} from './settingsForm';

let initial: GatewaySettingsValues = {
  metorialModels: true,
  fallbacks: true,
  zeroDataRetention: false,
  promptCachingAuto: true,
  promptCachingAffinity: 'instance',
  logRetentionDays: 30,
  contentLogging: true,
  contentRetentionDays: 14
};

describe('settings form', () => {
  it('sends nothing when nothing changed', () => {
    expect(toSettingsUpdateBody(initial, { ...initial })).toEqual({});
  });

  it('sends only changed sections, with nested objects whole', () => {
    expect(
      toSettingsUpdateBody(initial, {
        ...initial,
        zeroDataRetention: true,
        promptCachingAffinity: 'token',
        logRetentionDays: 90
      })
    ).toEqual({
      settings: {
        zeroDataRetention: { required: true },
        promptCaching: { mode: 'auto', affinity: 'token' }
      },
      logRetentionDays: 90
    });

    expect(toSettingsUpdateBody(initial, { ...initial, contentLogging: false })).toEqual({
      settings: { contentLogging: { enabled: false, retentionDays: 14 } }
    });
  });

  it('lists lowered retentions that delete data', () => {
    expect(
      getLoweredRetentions(initial, {
        ...initial,
        logRetentionDays: 7,
        contentRetentionDays: 1
      })
    ).toEqual([
      { label: 'Request logs', from: 30, to: 7 },
      { label: 'Prompts and responses', from: 14, to: 1 }
    ]);

    expect(getLoweredRetentions(initial, { ...initial, logRetentionDays: 90 })).toEqual([]);
    expect(
      getLoweredRetentions(
        { ...initial, contentLogging: false },
        { ...initial, contentRetentionDays: 1 }
      )
    ).toEqual([]);
  });

  it('includes a custom current retention in the options', () => {
    expect(retentionItems([7, 30], 45).map(item => item.id)).toEqual(['7', '30', '45']);
    expect(retentionItems([1, 7], 1)[0]).toEqual({ id: '1', label: '1 day' });
  });
});
