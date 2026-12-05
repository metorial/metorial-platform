import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { datadogDestination, DestinationError, encodeRecords, sendBatches } from '../src';
import { auditRecord, genericRecord, legacyAuditLog } from './fixtures';

vi.mock('@lowerdeck/ssrf', () => ({
  safeFetch: (input: string, init?: RequestInit) => fetch(input, init)
}));

let config = { apiKey: 'dd-secret', site: 'datadoghq.eu' };

let deliver = async (records: ReturnType<typeof auditRecord>[]) => {
  let plan = encodeRecords({
    provider: 'datadog',
    config,
    records: records.map(record => ({ record, meta: null }))
  });

  await sendBatches({ provider: 'datadog', config, batches: plan.batches });
};

describe('Datadog destination', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('delivers audit logs byte-for-byte like the legacy stream', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 202 }));

    await deliver([auditRecord(), auditRecord({ ...legacyAuditLog, id: 'aud_2' })]);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://http-intake.logs.datadoghq.eu/api/v2/logs',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'DD-API-KEY': 'dd-secret' }
      })
    );

    let legacyBody = JSON.stringify(
      [legacyAuditLog, { ...legacyAuditLog, id: 'aud_2' }].map(event => ({
        message: `${event.resource}.${event.action}`,
        service: 'metorial',
        ddsource: 'metorial-audit-log',
        status: 'info',
        timestamp: event.recordedAt,
        audit_log: event
      }))
    );

    expect(fetchMock.mock.calls[0]![1].body).toBe(legacyBody);
  });

  it('formats other sources with metorial metadata and tags', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 202 }));

    await deliver([genericRecord()]);

    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual([
      {
        message: 'Session started',
        service: 'metorial',
        ddsource: 'metorial-agent-tracking',
        ddtags: 'source:agent_tracking,type:session.started,signal:log',
        status: 'info',
        timestamp: '2026-08-13T10:00:00.000Z',
        metorial: {
          id: 'atr_1',
          source: 'agent_tracking',
          type: 'session.started',
          signal: 'log',
          organization_id: 'org_1',
          project_id: 'proj_1',
          instance_id: 'ins_1'
        },
        attributes: { model: 'claude' }
      }
    ]);
  });

  it('does not make a request for an empty batch', async () => {
    await datadogDestination.send({ config, entries: [] });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('classifies auth failures without exposing the API key', async () => {
    fetchMock.mockResolvedValue(
      new Response('Invalid API key dd-secret', { status: 403, statusText: 'Forbidden' })
    );

    let error = await deliver([auditRecord()]).catch(caught => caught);

    expect(error).toBeInstanceOf(DestinationError);
    expect(error.message).toBe('Datadog delivery failed with HTTP 403 Forbidden');
    expect(error.kind).toBe('auth');
    expect(error.details).toEqual({
      code: 'http_error',
      httpStatusCode: 403,
      httpStatusText: 'Forbidden',
      providerErrorCode: null,
      responseBody: 'Invalid API key [REDACTED]'
    });
  });

  it('honours Retry-After on rate limits', async () => {
    fetchMock.mockResolvedValue(
      new Response(null, { status: 429, headers: { 'Retry-After': '30' } })
    );

    let error = await deliver([auditRecord()]).catch(caught => caught);

    expect(error.kind).toBe('rate_limited');
    expect(error.retryAfterMs).toBe(30_000);
  });
});
