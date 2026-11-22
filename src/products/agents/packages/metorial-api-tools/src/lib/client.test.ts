import { describe, expect, it, vi } from 'vitest';
import { createFakeCatalog } from './_catalog';
import { createAgentApiClient, serializeQuery } from './client';

let token = 'tok_super_secret_value';
let catalog = createFakeCatalog();
let op = (key: string) => catalog.byKey.get(key)!;

let jsonResponse = (body: unknown, init?: ResponseInit) =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    ...init
  });

let createClient = (fetchImpl: typeof fetch) =>
  createAgentApiClient({
    baseUrl: 'https://api.example.com/',
    apiVersion: 'mt_2025_01_01_dashboard',
    instanceId: 'ins_1',
    getToken: async () => token,
    fetch: fetchImpl
  });

describe('agent api client', () => {
  it('sends auth, version and instance headers and encodes path params', async () => {
    let fetchMock = vi.fn(async () => jsonResponse({ id: 'thing 1' }));
    let client = createClient(fetchMock as any);

    let result = await client.call(op('things_get'), { thingId: 'a/b c' });

    expect(result).toEqual({ ok: true, status: 200, body: { id: 'thing 1' } });

    let [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.example.com/things/a%2Fb%20c');
    expect(init.method).toBe('GET');
    expect(init.redirect).toBe('manual');
    expect(init.headers).toMatchObject({
      Authorization: `Bearer ${token}`,
      'Metorial-Version': 'mt_2025_01_01_dashboard',
      'metorial-instance-id': 'ins_1'
    });
    expect(init.body).toBeUndefined();
  });

  it('puts query fields in the query string and ignores unknown fields', async () => {
    let fetchMock = vi.fn(async () => jsonResponse({ items: [] }));
    let client = createClient(fetchMock as any);

    await client.call(op('things_list'), {
      limit: 5,
      status: 'active',
      'metorial-instance-id': 'ins_evil',
      other: 'x'
    });

    let [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.example.com/things?limit=5&status=active');
    expect(JSON.stringify(init.headers)).not.toContain('ins_evil');
  });

  it('sends body fields as JSON for writes', async () => {
    let fetchMock = vi.fn(async () => jsonResponse({ id: 't' }, { status: 201 }));
    let client = createClient(fetchMock as any);

    let result = await client.call(op('things_create'), {
      name: 'x',
      note: null,
      unknown: 'dropped'
    });

    expect(result).toMatchObject({ ok: true, status: 201 });
    let [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ name: 'x', note: null });
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('rejects calls with missing path params without hitting the network', async () => {
    let fetchMock = vi.fn();
    let client = createClient(fetchMock as any);

    let result = await client.call(op('things_get'), {});

    expect(result).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('normalizes API errors', async () => {
    let client = createClient((async () =>
      jsonResponse(
        {
          object: 'error',
          ok: false,
          status: 404,
          code: 'not_found',
          message: 'No such thing'
        },
        { status: 404 }
      )) as any);

    let result = await client.call(op('things_get'), { thingId: 'x' });

    expect(result).toEqual({
      ok: false,
      status: 404,
      error: { status: 404, code: 'not_found', message: 'No such thing' }
    });
  });

  it('does not follow redirects', async () => {
    let client = createClient(
      (async () =>
        new Response(null, {
          status: 302,
          headers: { Location: 'https://evil.example' }
        })) as any
    );

    let result = await client.call(op('things_get'), { thingId: 'x' });

    expect(result).toMatchObject({
      ok: false,
      status: 302,
      error: { code: 'unexpected_redirect' }
    });
  });

  it('never leaks the token through errors', async () => {
    let client = createClient((async () => {
      throw new Error(`connect failed for Bearer ${token}`);
    }) as any);

    let thrown = await client.call(op('things_get'), { thingId: 'x' });
    expect(JSON.stringify(thrown)).not.toContain(token);
    expect(thrown).toMatchObject({ ok: false, status: 0, error: { code: 'network_error' } });

    let echoing = createClient((async () =>
      jsonResponse({ code: 'bad', message: `echo ${token}` }, { status: 400 })) as any);
    let echoed = await echoing.call(op('things_get'), { thingId: 'x' });
    expect(JSON.stringify(echoed)).not.toContain(token);

    let plain = createClient(
      (async () => new Response(`oops ${token}`, { status: 500 })) as any
    );
    expect(JSON.stringify(await plain.call(op('things_get'), { thingId: 'x' }))).not.toContain(
      token
    );
  });
});

describe('serializeQuery', () => {
  it('serializes nested objects and arrays with bracket notation', () => {
    let query = serializeQuery(
      {
        id: ['a', 'b'],
        created_at: { gt: new Date('2026-01-01T00:00:00.000Z') },
        skip: undefined
      },
      ['id', 'created_at', 'skip']
    );

    expect(decodeURIComponent(query)).toBe(
      'id[0]=a&id[1]=b&created_at[gt]=2026-01-01T00:00:00.000Z'
    );
  });
});
