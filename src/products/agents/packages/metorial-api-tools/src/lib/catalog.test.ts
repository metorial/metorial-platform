import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeVersion } from './_fixtures';
import { getAgentApiCatalog, registerAgentApiVersions } from './catalog';
import { deriveAgentApiGroup, deriveAgentApiKey, isValidAgentApiKey } from './keys';
import { renderAgentApiGroupCatalog } from './render';

let loadCatalog = async () => {
  registerAgentApiVersions(async () => ({
    versions: { mt_2025_01_01_dashboard: createFakeVersion() }
  }));
  return getAgentApiCatalog('member');
};

afterEach(() => {
  registerAgentApiVersions(async () => ({ versions: {} }));
});

describe('agent api catalog', () => {
  it('builds operations from an introspected version', async () => {
    let catalog = await loadCatalog();

    expect(catalog.surface).toBe('member');
    expect(catalog.apiVersion).toBe('mt_2025_01_01_dashboard');
    expect(catalog.operations.map(op => op.key)).toEqual([
      'dashboard_other_get',
      'dashboard_other_update',
      'dashboard_usage_timeline',
      'things_create',
      'things_delete',
      'things_get',
      'things_list',
      'things_rotate',
      'things_search',
      'things_update'
    ]);
    expect(catalog.byKey.size).toBe(catalog.operations.length);
  });

  it('skips denied, hidden, confidential and self-referential operations', async () => {
    let catalog = await loadCatalog();
    let keys = catalog.operations.map(op => op.key);

    expect(keys).not.toContain('dashboard_denied_get');
    expect(keys).not.toContain('things_secret');
    expect(keys).not.toContain('things_hidden');
    expect(keys.some(key => key.startsWith('conversations'))).toBe(false);
  });

  it('marks allowlisted dashboard operations and classifies their effect conservatively', async () => {
    let catalog = await loadCatalog();

    expect(catalog.byKey.get('dashboard_usage_timeline')).toMatchObject({
      dashboardOnly: true,
      effect: 'read',
      group: 'usage'
    });
    expect(catalog.byKey.get('dashboard_other_get')).toMatchObject({
      dashboardOnly: true,
      effect: 'write'
    });
    expect(catalog.byKey.get('dashboard_other_update')).toMatchObject({
      dashboardOnly: true,
      effect: 'destructive'
    });
    expect(catalog.byKey.get('things_get')!.dashboardOnly).toBe(false);
  });

  it('derives method, path params, effect, description and input schema', async () => {
    let catalog = await loadCatalog();

    let get = catalog.byKey.get('things_get')!;
    expect(get).toMatchObject({
      group: 'things',
      title: 'Get thing',
      method: 'GET',
      path: '/things/:thingId',
      pathParams: ['thingId'],
      effect: 'read'
    });
    expect(get.description).toBe('[things] Get thing. Retrieves a thing.');
    expect(get.inputSchema).toMatchObject({
      type: 'object',
      required: ['thingId'],
      properties: { thingId: { type: 'string' } }
    });

    let list = catalog.byKey.get('things_list')!;
    expect(list.queryFields).toEqual(['limit', 'status']);
    expect(list.inputSchema.properties).toMatchObject({
      limit: { type: 'number' },
      status: { type: 'string', enum: ['active', 'archived'], description: 'Filter by status' }
    });

    let create = catalog.byKey.get('things_create')!;
    expect(create.effect).toBe('write');
    expect(create.bodyFields).toEqual(['name', 'tags', 'config', 'note']);
    expect(create.inputSchema.required).toEqual(['name', 'note']);

    expect(catalog.byKey.get('things_rotate')!.effect).toBe('destructive');
    expect(catalog.byKey.get('things_delete')!.effect).toBe('destructive');
    expect(catalog.byKey.get('things_search')!.effect).toBe('write');
  });

  it('produces unique keys that match the tool name pattern', async () => {
    let catalog = await loadCatalog();
    let keys = catalog.operations.map(op => op.key);

    expect(new Set(keys).size).toBe(keys.length);
    for (let key of keys) expect(isValidAgentApiKey(key)).toBe(true);
  });

  it('describes groups with operation counts', async () => {
    let catalog = await loadCatalog();
    let things = catalog.groups.find(g => g.group == 'things')!;

    expect(things).toEqual({
      group: 'things',
      description: 'A thing is something you can manage.',
      operationCount: 7
    });
    expect(catalog.groups.map(g => g.group)).toEqual(['other', 'things', 'usage']);
  });

  it('renders the group catalog as markdown lines', async () => {
    let rendered = renderAgentApiGroupCatalog(await loadCatalog());

    expect(rendered).toContain(
      '- `things` (7 operations): A thing is something you can manage.'
    );
    expect(rendered.split('\n')).toHaveLength(3);
  });

  it('loads lazily and caches per surface', async () => {
    let loader = vi.fn(async () => ({
      versions: { mt_2025_01_01_dashboard: createFakeVersion() }
    }));

    registerAgentApiVersions(loader);
    expect(loader).not.toHaveBeenCalled();

    let [a, b] = await Promise.all([
      getAgentApiCatalog('member'),
      getAgentApiCatalog('member')
    ]);
    expect(a).toBe(b);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not cache a failed load', async () => {
    let attempts = 0;
    registerAgentApiVersions(async () => {
      attempts++;
      if (attempts == 1) throw new Error('boom');
      return { versions: { mt_2025_01_01_dashboard: createFakeVersion() } };
    });

    await expect(getAgentApiCatalog('member')).rejects.toThrow('boom');
    await expect(getAgentApiCatalog('member')).resolves.toBeDefined();
  });

  it('rejects when the surface version is not registered', async () => {
    registerAgentApiVersions(async () => ({ versions: {} }));
    await expect(getAgentApiCatalog('consumer')).rejects.toThrow('mt_2026_04_01_consumer');
  });
});

describe('key derivation', () => {
  it('snake-cases sdk paths and honors admin aliases', () => {
    expect(deriveAgentApiKey('customProviders.versions.create')).toBe(
      'custom_providers_versions_create'
    );
    expect(deriveAgentApiKey('providerDeployments.create')).toBe(
      'providers_deployments_create'
    );
    expect(deriveAgentApiKey('providers.versions.list')).toBe('providers_versions_list');
  });

  it('bounds long keys deterministically', () => {
    let sdkPath =
      'consumer.consumerInternal.oauth.authorizations.connectMagicMcpEndpointForever';
    let key = deriveAgentApiKey(sdkPath);

    expect(key.length).toBeLessThanOrEqual(64);
    expect(isValidAgentApiKey(key)).toBe(true);
    expect(deriveAgentApiKey(sdkPath)).toBe(key);
  });

  it('derives groups from the resource segment', () => {
    expect(deriveAgentApiGroup('providers.versions.list')).toBe('providers');
    expect(deriveAgentApiGroup('providerDeployments.create')).toBe('provider_deployments');
    expect(deriveAgentApiGroup('management.organization.apiKeys.list')).toBe('api_keys');
    expect(deriveAgentApiGroup('management.organization.get')).toBe('organization');
    expect(deriveAgentApiGroup('dashboard.usage.timeline')).toBe('usage');
  });
});
