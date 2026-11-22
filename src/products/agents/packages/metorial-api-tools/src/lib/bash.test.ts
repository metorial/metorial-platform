import { describe, expect, it, vi } from 'vitest';
import { createMetorialBashCommand } from './bash';
import { createFakeCatalog } from './_catalog';
import type { AgentApiClient } from './types';

let catalog = createFakeCatalog();

let createCommand = (call?: AgentApiClient['call']) => {
  let client: AgentApiClient = {
    call: vi.fn(
      call ?? (async () => ({ ok: true as const, status: 200, body: { items: [1, 2] } }))
    )
  };
  let command = createMetorialBashCommand({ catalog, client });
  let ctx = {
    cwd: '/workspace',
    fs: {
      resolvePath: (base: string, path: string) =>
        path.startsWith('/') ? path : `${base}/${path}`,
      readFile: async (path: string) => {
        if (path == '/workspace/input.json') return '{"limit": 3}';
        throw new Error('ENOENT');
      }
    }
  } as any;
  return { client, run: (...args: string[]) => command.execute(args, ctx) };
};

describe('metorial bash command', () => {
  it('is named metorial', () => {
    expect(createCommand().client).toBeDefined();
    expect(createMetorialBashCommand({ catalog, client: { call: vi.fn() } }).name).toBe(
      'metorial'
    );
  });

  it('runs read operations by key and prints JSON', async () => {
    let { run, client } = createCommand();

    let result = await run('things_list', '--json', '{"limit": 2}');

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ items: [1, 2] });
    expect(client.call).toHaveBeenCalledWith(catalog.byKey.get('things_list'), { limit: 2 });
  });

  it('resolves group and operation words and maps positionals to path params', async () => {
    let { run, client } = createCommand();

    let result = await run('things', 'get', 'thing_9');

    expect(result.exitCode).toBe(0);
    expect(client.call).toHaveBeenCalledWith(catalog.byKey.get('things_get'), {
      thingId: 'thing_9'
    });
  });

  it('coerces flags by schema type and accepts --json @file', async () => {
    let { run, client } = createCommand();

    await run('things', 'list', '--limit', '7', '--status=active');
    expect(client.call).toHaveBeenLastCalledWith(catalog.byKey.get('things_list'), {
      limit: 7,
      status: 'active'
    });

    await run('things', 'list', '--json', '@input.json');
    expect(client.call).toHaveBeenLastCalledWith(catalog.byKey.get('things_list'), {
      limit: 3
    });
  });

  it('refuses write and destructive operations', async () => {
    let { run, client } = createCommand();

    for (let args of [
      ['things', 'create', '--json', '{"name":"x"}'],
      ['things_rotate', 'thing_1'],
      ['things', 'delete', 'thing_1'],
      ['things_search', '--json', '{"query":"x"}']
    ]) {
      let result = await run(...args);
      expect(result.exitCode).not.toBe(0);
      expect(result.stdout).toBe('');
      expect(result.stderr).toContain('cannot run from bash');
    }

    expect(client.call).not.toHaveBeenCalled();
  });

  it('refuses dashboard-only operations that are not read-allowlisted', async () => {
    let { run, client } = createCommand();

    expect((await run('dashboard_other_get')).exitCode).not.toBe(0);
    expect(client.call).not.toHaveBeenCalled();

    expect((await run('dashboard_usage_timeline')).exitCode).toBe(0);
  });

  it('reports API errors on stderr with a non-zero exit code', async () => {
    let { run } = createCommand(async () => ({
      ok: false,
      status: 404,
      error: { code: 'not_found', message: 'No such thing' }
    }));

    let result = await run('things', 'get', 'x');

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('404 not_found: No such thing');
  });

  it('rejects unknown operations, options and malformed json', async () => {
    let { run } = createCommand();

    expect((await run('nope', 'nothing')).exitCode).toBe(1);
    expect((await run('things', 'list', '--bogus', '1')).stderr).toContain('unknown option');
    expect((await run('things', 'list', '--json', '{nope')).stderr).toContain(
      'invalid --json'
    );
    expect((await run('things', 'list', 'extra')).stderr).toContain('unexpected argument');
  });

  it('lists groups, group operations and schemas', async () => {
    let { run } = createCommand();

    expect((await run()).stdout).toContain('things (7)');

    let list = await run('things');
    expect(list.stdout).toContain('things_get\tread\tGET /things/:thingId');
    expect(list.stdout).toContain('things_create\twrite');

    let described = await run('describe', 'things', 'get');
    expect(JSON.parse(described.stdout)).toMatchObject({ key: 'things_get', effect: 'read' });
  });
});
