import { describe, expect, it } from 'vitest';
import { getOfferingConnectionStatus, sortConnectionsByPriority } from './offeringStatus';

let connection = (
  id: string,
  provider: string,
  status: 'pending' | 'valid' | 'invalid' | 'disabled',
  priority = 0
) => ({ id, name: id, priority, status, provider: { slug: provider } });

describe('getOfferingConnectionStatus', () => {
  let base = { metorialEnabled: true, providerSupported: true };

  it('handles the Metorial provider', () => {
    expect(
      getOfferingConnectionStatus({ ...base, providerSlug: 'metorial', connections: [] }).kind
    ).toBe('managed');
    expect(
      getOfferingConnectionStatus({
        ...base,
        metorialEnabled: false,
        providerSlug: 'metorial',
        connections: []
      }).kind
    ).toBe('managed_off');
  });

  it('prefers a valid connection over a higher priority invalid one', () => {
    let result = getOfferingConnectionStatus({
      ...base,
      providerSlug: 'openai',
      connections: [
        connection('broken', 'openai', 'invalid', 10),
        connection('ok', 'openai', 'valid', 1),
        connection('other', 'anthropic', 'valid', 50)
      ]
    });

    expect(result).toMatchObject({ kind: 'connected', count: 2, connection: { id: 'ok' } });
  });

  it('reports invalid, checking and missing connections', () => {
    expect(
      getOfferingConnectionStatus({
        ...base,
        providerSlug: 'openai',
        connections: [
          connection('a', 'openai', 'invalid'),
          connection('b', 'openai', 'pending')
        ]
      }).kind
    ).toBe('checking');
    expect(
      getOfferingConnectionStatus({
        ...base,
        providerSlug: 'openai',
        connections: [connection('a', 'openai', 'invalid')]
      }).kind
    ).toBe('invalid');
    expect(
      getOfferingConnectionStatus({ ...base, providerSlug: 'groq', connections: [] }).kind
    ).toBe('not_connected');
    expect(
      getOfferingConnectionStatus({
        ...base,
        providerSupported: false,
        providerSlug: 'bedrock',
        connections: []
      }).kind
    ).toBe('unsupported');
  });
});

describe('sortConnectionsByPriority', () => {
  it('sorts by priority, then name', () => {
    expect(
      sortConnectionsByPriority([
        connection('b', 'x', 'valid', 1),
        connection('c', 'x', 'valid', 5),
        connection('a', 'x', 'valid', 1)
      ]).map(c => c.id)
    ).toEqual(['c', 'a', 'b']);
  });
});
