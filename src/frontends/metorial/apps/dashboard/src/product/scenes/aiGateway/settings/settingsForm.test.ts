import { describe, expect, it } from 'vitest';
import {
  getLoweredRetentions,
  type GatewaySettingsValues,
  retentionItems,
  toGlobalRulesBody,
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
    ).toEqual({ logRetentionDays: 90 });

    expect(toSettingsUpdateBody(initial, { ...initial, contentRetentionDays: 30 })).toEqual({
      settings: { contentLogging: { retentionDays: 30 } }
    });
  });

  it('sends global rule changes as whole sections and keeps enforcement', () => {
    expect(toGlobalRulesBody(null, initial, { ...initial })).toBeNull();

    expect(
      toGlobalRulesBody(
        {
          guardrails: null,
          responseCache: null,
          promptCaching: { mode: 'auto', affinity: 'instance', enforced: true },
          data: null
        },
        initial,
        { ...initial, zeroDataRetention: true, promptCachingAffinity: 'token' }
      )
    ).toEqual({
      data: { zdr: { required: true }, contentLogging: { enabled: true } },
      promptCaching: { mode: 'auto', affinity: 'token', enforced: true }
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
