import { describe, expect, it } from 'vitest';
import {
  describeExportFilter,
  exportCreatedByLabel,
  type GatewayExport,
  isGroupByAllowed,
  summarizeExportFilter,
  summarizeExportShape,
  toExportBody
} from './exportFormat';

let emptyFilter: GatewayExport['filter'] = {
  tokenId: [],
  consumerId: [],
  model: [],
  virtualModelId: [],
  ruleId: [],
  provider: [],
  providerConnectionId: [],
  status: [],
  source: []
};

let from = new Date('2026-01-01T00:00:00Z');
let to = new Date('2026-01-08T00:00:00Z');

describe('export format', () => {
  it('builds a usage body and drops a group by that conflicts with the interval', () => {
    expect(
      toExportBody({
        kind: 'usage',
        format: 'csv',
        from,
        to,
        filter: { model: ['gpt-5'], cacheHit: true },
        groupBy: 'status',
        interval: '1h',
        includeContent: true
      })
    ).toEqual({
      kind: 'usage',
      format: 'csv',
      from,
      to,
      model: ['gpt-5'],
      cacheHit: true,
      interval: '1h'
    });

    expect(isGroupByAllowed('status', null)).toBe(true);
    expect(isGroupByAllowed('model', '1d')).toBe(true);
  });

  it('only includes content for JSONL log exports', () => {
    let base = {
      kind: 'logs' as const,
      from,
      to,
      filter: {},
      groupBy: 'model' as const,
      interval: '1h' as const,
      includeContent: true
    };

    expect(toExportBody({ ...base, format: 'jsonl' })).toEqual({
      kind: 'logs',
      format: 'jsonl',
      from,
      to,
      includeContent: true
    });
    expect(toExportBody({ ...base, format: 'csv' }).includeContent).toBeUndefined();
  });

  it('summarizes filters compactly', () => {
    expect(summarizeExportFilter(emptyFilter)).toBe('All requests');
    expect(
      summarizeExportFilter({
        ...emptyFilter,
        tokenId: ['a', 'b'],
        model: ['gpt-5'],
        provider: ['openai', 'anthropic', 'google'],
        status: ['failed']
      })
    ).toBe('2 tokens · gpt-5 · 3 providers · Failed');
    expect(describeExportFilter({ ...emptyFilter, model: ['a', 'b'] })).toEqual([
      'Models: a, b'
    ]);
  });

  it('describes the export shape', () => {
    expect(
      summarizeExportShape({
        kind: 'usage',
        groupBy: 'model',
        interval: '1d',
        includeContent: false
      })
    ).toBe('By model, daily');
    expect(
      summarizeExportShape({
        kind: 'usage',
        groupBy: null,
        interval: null,
        includeContent: false
      })
    ).toBe('Totals for the range');
    expect(
      summarizeExportShape({
        kind: 'logs',
        groupBy: null,
        interval: null,
        includeContent: true
      })
    ).toBe('One row per request, with content');
  });

  it('resolves the creator name, falling back by actor type', () => {
    let names = new Map([['act_1', 'Jane Doe']]);

    expect(exportCreatedByLabel({ type: 'org_actor', id: 'act_1' }, names)).toBe('Jane Doe');
    expect(exportCreatedByLabel({ type: 'org_actor', id: 'act_2' }, names)).toBe('API key');
    expect(exportCreatedByLabel({ type: 'consumer_profile', id: 'x' }, names)).toBe(
      'Consumer profile'
    );
  });
});
