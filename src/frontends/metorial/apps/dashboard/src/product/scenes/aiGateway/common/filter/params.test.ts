import { describe, expect, it } from 'vitest';
import {
  applyGatewayFilter,
  fromLogDrainFilter,
  hasGatewayFilter,
  parseGatewayFilter,
  serializeGatewayFilter,
  toFilterQuery,
  toLogDrainFilter,
  toUsageQuery
} from './params';
import type { GatewayUsageFilter } from './types';

let fullFilter: GatewayUsageFilter = {
  tokenId: ['tok_1', 'tok_2'],
  consumerId: ['con_1'],
  model: ['claude-sonnet-4-5', 'gpt-5'],
  virtualModelId: ['vm_1'],
  ruleId: ['vm_1:rule_a'],
  provider: ['openai', 'metorial'],
  providerConnectionId: ['pc_1'],
  status: ['failed', 'rejected'],
  source: ['api'],
  cacheHit: false,
  guardrailCheck: 'pii',
  guardrailAction: 'block'
};

describe('parseGatewayFilter', () => {
  it('reads comma lists and single values', () => {
    let params = new URLSearchParams(
      'token=tok_1,tok_2&model=gpt-5&status=failed&cache=hit&guardrail=pii&action=redact'
    );

    expect(parseGatewayFilter(params)).toEqual({
      tokenId: ['tok_1', 'tok_2'],
      model: ['gpt-5'],
      status: ['failed'],
      cacheHit: true,
      guardrailCheck: 'pii',
      guardrailAction: 'redact'
    });
  });

  it('accepts repeated keys, trims and dedupes', () => {
    let params = new URLSearchParams('model=a,%20b&model=b&model=&provider=openai');
    expect(parseGatewayFilter(params)).toEqual({ model: ['a', 'b'], provider: ['openai'] });
  });

  it('drops values outside the allowed enums', () => {
    let params = new URLSearchParams(
      'status=failed,nope&source=cli&cache=maybe&action=delete'
    );
    expect(parseGatewayFilter(params)).toEqual({ status: ['failed'] });
  });

  it('ignores unrelated params', () => {
    expect(parseGatewayFilter(new URLSearchParams('range=7d&request=req_1'))).toEqual({});
  });
});

describe('serializeGatewayFilter', () => {
  it('round-trips through the URL', () => {
    let query = serializeGatewayFilter(fullFilter);

    expect(query).toEqual({
      token: 'tok_1,tok_2',
      consumer: 'con_1',
      model: 'claude-sonnet-4-5,gpt-5',
      vm: 'vm_1',
      rule: 'vm_1:rule_a',
      provider: 'openai,metorial',
      conn: 'pc_1',
      status: 'failed,rejected',
      source: 'api',
      cache: 'miss',
      guardrail: 'pii',
      action: 'block'
    });
    expect(parseGatewayFilter(new URLSearchParams(query))).toEqual(fullFilter);
  });

  it('omits empty fields', () => {
    expect(serializeGatewayFilter({ model: [], status: [] })).toEqual({});
    expect(serializeGatewayFilter(null)).toEqual({});
  });
});

describe('applyGatewayFilter', () => {
  it('replaces filter params, keeps the rest and resets the cursor', () => {
    let params = new URLSearchParams(
      'model=a&range=7d&after=cur_1&before=cur_0&request=req_1'
    );
    let next = applyGatewayFilter(params, { status: ['failed'] });

    expect(next.get('model')).toBeNull();
    expect(next.get('status')).toBe('failed');
    expect(next.get('range')).toBe('7d');
    expect(next.get('request')).toBe('req_1');
    expect(next.get('after')).toBeNull();
    expect(next.get('before')).toBeNull();
    expect(params.get('model')).toBe('a');
  });
});

describe('hasGatewayFilter', () => {
  it('detects active filters', () => {
    expect(hasGatewayFilter({})).toBe(false);
    expect(hasGatewayFilter({ model: [] })).toBe(false);
    expect(hasGatewayFilter({ cacheHit: false })).toBe(true);
  });
});

describe('toFilterQuery and toUsageQuery', () => {
  it('maps the filter onto API query fields', () => {
    expect(toFilterQuery(fullFilter)).toEqual(fullFilter);
    expect(toFilterQuery({ model: [], cacheHit: undefined })).toEqual({});
    expect(toFilterQuery(undefined)).toEqual({});
  });

  it('adds the time range', () => {
    let from = new Date('2026-11-01T00:00:00Z');
    let to = new Date('2026-11-08T00:00:00Z');

    expect(toUsageQuery({ provider: ['openai'], cacheHit: true }, { from, to })).toEqual({
      from,
      to,
      provider: ['openai'],
      cacheHit: true
    });
    expect(toUsageQuery(null, { from, to })).toEqual({ from, to });
  });
});

describe('log drain filters', () => {
  it('converts to the drain filter shape and back', () => {
    let drain = toLogDrainFilter(fullFilter);

    expect(drain).toEqual({
      tokenIds: ['tok_1', 'tok_2'],
      consumerIds: ['con_1'],
      models: ['claude-sonnet-4-5', 'gpt-5'],
      virtualModelIds: ['vm_1'],
      ruleIds: ['vm_1:rule_a'],
      providers: ['openai', 'metorial'],
      providerConnectionIds: ['pc_1'],
      statuses: ['failed', 'rejected'],
      sources: ['api'],
      cacheHit: false,
      guardrail: { check: 'pii', action: 'block' }
    });
    expect(fromLogDrainFilter(drain)).toEqual(fullFilter);
  });

  it('handles the nullable stored shape', () => {
    expect(
      fromLogDrainFilter({
        tokenIds: null,
        consumerIds: [],
        models: ['gpt-5'],
        virtualModelIds: null,
        ruleIds: null,
        providers: null,
        providerConnectionIds: null,
        connectionOwner: 'customer',
        statuses: null,
        sources: null,
        cacheHit: null,
        guardrail: null
      })
    ).toEqual({ model: ['gpt-5'] });
    expect(fromLogDrainFilter(null)).toEqual({});
    expect(toLogDrainFilter({})).toEqual({});
  });
});
