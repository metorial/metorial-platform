import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  gateway: {
    export: {
      create: vi.fn(),
      get: vi.fn(),
      list: vi.fn(),
      cancel: vi.fn(),
      getDownloadUrl: vi.fn()
    }
  },
  fire: vi.fn(),
  findInstance: vi.fn(),
  createDelegatedFile: vi.fn(),
  listFiles: vi.fn(),
  updateDelegatedFileSize: vi.fn(),
  getConsumerById: vi.fn()
}));

vi.mock('@metorial/db', () => ({
  db: { instance: { findUnique: mocks.findInstance } },
  ID: { generateId: async () => 'fil_1' }
}));

vi.mock('@metorial/fabric', () => ({ Fabric: { fire: mocks.fire } }));

vi.mock('../src/lib/client', () => ({
  requireAiGateway: () => mocks.gateway,
  ignoreNotFound: (promise: Promise<unknown>) => promise
}));

vi.mock('@metorial/module-consumer-core', () => ({
  consumerService: { getConsumerById: mocks.getConsumerById }
}));

vi.mock('@metorial/module-file', () => ({
  aiGatewayExportFilePurposeSlug: 'ai_gateway_export',
  purposes: { ai_gateway_export: Promise.resolve({ slug: 'ai_gateway_export' }) },
  fileService: {
    createDelegatedFile: mocks.createDelegatedFile,
    listFiles: mocks.listFiles,
    updateDelegatedFileSize: mocks.updateDelegatedFileSize
  }
}));

import { aiGatewayExportService } from '../src/services/aiGatewayExport';

let from = new Date('2026-11-16T12:00:00.000Z');
let to = new Date('2026-11-23T12:00:00.000Z');
let expiresAt = new Date('2026-11-30T12:00:00.000Z');

let instance = {
  oid: 3n,
  id: 'inst_1',
  name: 'Default',
  status: 'active',
  aiGatewayInstanceId: 'agin_1',
  organization: { oid: 1n, id: 'org_1', name: 'Acme', status: 'active' },
  project: { oid: 2n, id: 'proj_1', name: 'Production', status: 'active' }
} as any;

let scope = { organizationId: 'org_1', instanceId: 'inst_1' };

let auditScope = {
  organizationOid: 1n,
  instanceOid: 3n,
  actor: { type: 'member', id: 'mem_1' },
  context: {}
} as any;

let gatewayExport = (overrides: Record<string, unknown> = {}) => ({
  id: 'agex_1',
  status: 'queued',
  kind: 'logs',
  format: 'csv',
  from,
  to,
  filter: { consumerRefs: ['icon_1'] },
  groupBy: null,
  interval: null,
  includeContent: false,
  rows: 0,
  bytes: 0,
  parts: 0,
  truncated: false,
  error: null,
  fileRef: 'fil_1',
  createdBy: { type: 'member', id: 'mem_1' },
  completedAt: null,
  expiresAt,
  createdAt: to,
  ...overrides
});

let file = (overrides: Record<string, unknown> = {}) => ({
  id: 'fil_1',
  fileSize: 0n,
  delegatorOid: 5n,
  ...overrides
});

let create = (canReadInferenceLogs = true) =>
  aiGatewayExportService.create({
    instance,
    auditScope,
    canReadInferenceLogs,
    input: {
      kind: 'logs',
      format: 'csv',
      filter: { from, consumerIds: ['con_1'], modelSlugs: ['openai/gpt-5'] }
    }
  });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getConsumerById.mockResolvedValue({ id: 'icon_1' });
  mocks.gateway.export.create.mockResolvedValue(gatewayExport());
  mocks.createDelegatedFile.mockResolvedValue(file());
  mocks.listFiles.mockResolvedValue({
    run: vi.fn().mockResolvedValue({ items: [file()] })
  });
});

describe('aiGatewayExportService.create', () => {
  it('starts the export in the gateway and links it to a delegated file that expires with it', async () => {
    let created = await create();

    expect(mocks.gateway.export.create).toHaveBeenCalledWith({
      ...scope,
      kind: 'logs',
      format: 'csv',
      from,
      to: undefined,
      filter: { modelSlugs: ['openai/gpt-5'], consumerRefs: ['icon_1'] },
      groupBy: undefined,
      interval: undefined,
      includeContent: undefined,
      fileRef: 'fil_1',
      createdBy: { type: 'member', id: 'mem_1' }
    });
    expect(mocks.createDelegatedFile).toHaveBeenCalledWith({
      project: instance.project,
      instance,
      purpose: 'ai_gateway_export',
      delegatorKey: 'ai-gateway-export',
      delegatorRef: { exportId: 'agex_1' },
      input: {
        id: 'fil_1',
        name: 'ai-gateway-logs-20261116T1200Z-20261123T1200Z.csv',
        mimeType: 'text/csv; charset=utf-8',
        size: 0,
        expiresAt
      }
    });
    expect(created).toEqual({ export: gatewayExport(), file: file() });
    expect(mocks.fire).toHaveBeenCalledWith('ai_gateway.export.created:after', {
      auditScope,
      instance,
      export: {
        id: 'agex_1',
        kind: 'logs',
        format: 'csv',
        from,
        to,
        query: { filter: { consumerRefs: ['icon_1'] }, groupBy: null, interval: null },
        includeContent: false,
        expiresAt
      }
    });
  });

  it('refuses log exports to callers who cannot read inference logs', async () => {
    await expect(create(false)).rejects.toMatchObject({ data: { status: 403 } });
    expect(mocks.gateway.export.create).not.toHaveBeenCalled();
  });

  it('cancels the gateway export when its file cannot be created', async () => {
    mocks.createDelegatedFile.mockRejectedValue(new Error('no file'));

    await expect(create()).rejects.toThrow('no file');

    expect(mocks.gateway.export.cancel).toHaveBeenCalledWith({ ...scope, exportId: 'agex_1' });
    expect(mocks.fire).not.toHaveBeenCalled();
  });
});

describe('aiGatewayExportService reads', () => {
  it('attaches the file and takes the size of the finished export', async () => {
    let completed = gatewayExport({ status: 'completed', bytes: 120 });
    mocks.gateway.export.get.mockResolvedValue(completed);
    mocks.updateDelegatedFileSize.mockResolvedValue(file({ fileSize: 120n }));

    let result = await aiGatewayExportService.get({ instance, exportId: 'agex_1' });

    expect(mocks.gateway.export.get).toHaveBeenCalledWith({ ...scope, exportId: 'agex_1' });
    expect(mocks.listFiles).toHaveBeenCalledWith(
      expect.objectContaining({ ids: ['fil_1'], purpose: ['ai_gateway_export'] })
    );
    expect(mocks.updateDelegatedFileSize).toHaveBeenCalledWith({ file: file(), size: 120 });
    expect(result).toEqual({ export: completed, file: file({ fileSize: 120n }) });
  });

  it('leaves the file size alone while the export runs', async () => {
    mocks.gateway.export.get.mockResolvedValue(
      gatewayExport({ status: 'running', bytes: 64 })
    );

    await aiGatewayExportService.get({ instance, exportId: 'agex_1' });

    expect(mocks.updateDelegatedFileSize).not.toHaveBeenCalled();
  });

  it('lists gateway exports with their files, and without a file once it is gone', async () => {
    mocks.gateway.export.list.mockResolvedValue({
      items: [gatewayExport(), gatewayExport({ id: 'agex_2', fileRef: 'fil_2' })],
      pagination: { has_more_after: false, has_more_before: false }
    });

    let list = await aiGatewayExportService
      .list({ instance })
      .run({ limit: 10, order: 'desc' });

    expect(mocks.gateway.export.list).toHaveBeenCalledWith({
      ...scope,
      limit: 10,
      order: 'desc'
    });
    expect(list.items.map(item => [item.export.id, item.file?.id ?? null])).toEqual([
      ['agex_1', 'fil_1'],
      ['agex_2', null]
    ]);
  });
});

describe('aiGatewayExportService.getDownloadUrl', () => {
  it('asks the gateway for a signed URL of the export behind the file', async () => {
    mocks.findInstance.mockResolvedValue(instance);
    mocks.gateway.export.getDownloadUrl.mockResolvedValue({
      object: 'ai_gateway#export_download_url',
      url: 'https://storage.test/export.csv',
      expiresAt
    });

    expect(
      await aiGatewayExportService.getDownloadUrl({
        file: { instanceOid: 3n, delegatorRef: { exportId: 'agex_1' } }
      })
    ).toMatchObject({ url: 'https://storage.test/export.csv', expiresAt });
    expect(mocks.gateway.export.getDownloadUrl).toHaveBeenCalledWith({
      ...scope,
      exportId: 'agex_1'
    });
  });

  it.each([
    [{ instanceOid: 3n, delegatorRef: { kind: 'logs' } }],
    [{ instanceOid: null, delegatorRef: { exportId: 'agex_1' } }]
  ])('refuses a file that does not point at an export: %o', async exportFile => {
    mocks.findInstance.mockResolvedValue(instance);

    await expect(
      aiGatewayExportService.getDownloadUrl({ file: exportFile })
    ).rejects.toMatchObject({ data: { status: 412 } });
    expect(mocks.gateway.export.getDownloadUrl).not.toHaveBeenCalled();
  });
});
