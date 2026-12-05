import { afterEach, describe, expect, it, vi } from 'vitest';
import { destinationFetch, routeDestinationTrafficThrough } from '../src';

let safeFetch = vi.fn();

vi.mock('@lowerdeck/ssrf', () => ({ safeFetch: (...args: any[]) => safeFetch(...args) }));

describe('destinationFetch', () => {
  afterEach(() => {
    routeDestinationTrafficThrough(null);
    vi.unstubAllGlobals();
    safeFetch.mockReset();
  });

  it('uses the SSRF-safe fetch by default', async () => {
    safeFetch.mockResolvedValue(new Response(null, { status: 202 }));

    await destinationFetch('https://http-intake.logs.datadoghq.com/api/v2/logs', {
      method: 'POST'
    });

    expect(safeFetch).toHaveBeenCalledWith(
      'https://http-intake.logs.datadoghq.com/api/v2/logs',
      {
        method: 'POST',
        signal: expect.any(AbortSignal)
      }
    );
  });

  it('rewrites requests to the upstream proxy when one is set', async () => {
    let fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    routeDestinationTrafficThrough('http://127.0.0.1:9999/');

    await destinationFetch('https://acme.splunkcloud.com/services/collector?x=1', {
      method: 'POST'
    });

    expect(safeFetch).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:9999/acme.splunkcloud.com/services/collector?x=1',
      { method: 'POST', signal: expect.any(AbortSignal) }
    );
  });
});
