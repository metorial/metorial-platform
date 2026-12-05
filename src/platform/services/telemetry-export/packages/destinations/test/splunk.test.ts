import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeRecords, sendBatches, splunkDestination, toDestinationError } from '../src';
import { auditRecord, genericRecord, legacyAuditLog } from './fixtures';

vi.mock('@lowerdeck/ssrf', () => ({
  safeFetch: (input: string, init?: RequestInit) => fetch(input, init)
}));

let endpoint = 'https://http-inputs.acme.splunkcloud.com/services/collector';

let deliver = async (config: Record<string, unknown>, records: any[]) => {
  let plan = encodeRecords({
    provider: 'splunk',
    config,
    records: records.map(record => ({ record, meta: null }))
  });

  await sendBatches({ provider: 'splunk', config, batches: plan.batches });
};

let ok = () =>
  new Response(JSON.stringify({ text: 'Success', code: 0 }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });

describe('Splunk destination', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('delivers audit log HEC envelopes byte-for-byte like the legacy stream', async () => {
    fetchMock.mockResolvedValue(ok());

    let config = {
      endpoint,
      token: 'splunk-secret',
      index: 'audit',
      source: 'metorial',
      sourcetype: '_json'
    };

    await deliver(config, [auditRecord(), auditRecord({ ...legacyAuditLog, id: 'aud_2' })]);

    expect(fetchMock).toHaveBeenCalledWith(
      endpoint,
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Splunk splunk-secret' }
      })
    );

    let legacyBody = [legacyAuditLog, { ...legacyAuditLog, id: 'aud_2' }]
      .map(event =>
        JSON.stringify({
          time: event.recordedAt.getTime() / 1000,
          event,
          index: 'audit',
          source: 'metorial',
          sourcetype: '_json'
        })
      )
      .join('\n');

    expect(fetchMock.mock.calls[0]![1].body).toBe(legacyBody);
  });

  it('omits unset metadata for audit logs', async () => {
    fetchMock.mockResolvedValue(ok());

    await deliver({ endpoint, token: 't' }, [auditRecord()]);

    expect(Object.keys(JSON.parse(fetchMock.mock.calls[0]![1].body))).toEqual([
      'time',
      'event'
    ]);
  });

  it('uses the source sourcetype for other sources unless one is configured', async () => {
    fetchMock.mockResolvedValue(ok());
    await deliver({ endpoint, token: 't' }, [genericRecord()]);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).sourcetype).toBe(
      'metorial:agent_tracking'
    );

    fetchMock.mockResolvedValue(ok());
    await deliver({ endpoint, token: 't', sourcetype: 'custom' }, [genericRecord()]);
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body).sourcetype).toBe('custom');
  });

  it('does not make a request for an empty batch', async () => {
    await splunkDestination.send({ config: { endpoint, token: 't' }, entries: [] });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('classifies HEC token errors as auth failures', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ text: 'Invalid token', code: 4 }), { status: 200 })
    );

    await expect(
      deliver({ endpoint, token: 'splunk-secret' }, [auditRecord()])
    ).rejects.toMatchObject({
      message: 'Splunk delivery failed with response code 4',
      kind: 'auth',
      details: {
        code: 'provider_error',
        httpStatusCode: 200,
        httpStatusText: null,
        providerErrorCode: '4',
        responseBody: '{"text":"Invalid token","code":4}'
      }
    });
  });

  it('classifies a busy server as rate limited', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ text: 'Server is busy', code: 9 }), { status: 200 })
    );

    await expect(deliver({ endpoint, token: 't' }, [auditRecord()])).rejects.toMatchObject({
      kind: 'rate_limited'
    });
  });

  it('reports server errors as transient without exposing the token', async () => {
    fetchMock.mockResolvedValue(
      new Response('down for splunk-secret', { status: 503, statusText: 'Unavailable' })
    );

    let error = await deliver({ endpoint, token: 'splunk-secret' }, [auditRecord()]).catch(
      caught => caught
    );

    expect(error.message).toBe('Splunk delivery failed with HTTP 503 Unavailable');
    expect(error.kind).toBe('transient');
    expect(error.details.responseBody).toBe('down for [REDACTED]');
  });

  it('treats a response body timeout as a transient delivery failure', async () => {
    let response = ok();
    vi.spyOn(response, 'text').mockRejectedValue(
      new DOMException('Timed out', 'TimeoutError')
    );
    fetchMock.mockResolvedValue(response);

    await expect(
      deliver({ endpoint, token: 't' }, [auditRecord()]).catch(toDestinationError)
    ).resolves.toMatchObject({ kind: 'transient', details: { code: 'network_error' } });
  });
});
