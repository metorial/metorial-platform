import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({ loadAttachmentContent: vi.fn(), findFirstOrThrow: vi.fn() }));

vi.mock('@metorial/db', () => ({
  db: { productAssistantProjectFile: { findFirstOrThrow: mocks.findFirstOrThrow } }
}));
vi.mock('../../services/attachment', () => ({
  productAssistantConversationAttachmentService: {}
}));
vi.mock('../attachments/content', () => ({
  loadAttachmentContent: mocks.loadAttachmentContent
}));

import {
  createProjectFileImageLoader,
  createProjectFilesMount,
  projectFilePath
} from './mount';

let record = (name: string, kind: 'text' | 'image') =>
  ({
    id: `pf_${name}`,
    name,
    kind,
    mediaType: kind == 'image' ? 'image/png' : 'text/markdown',
    byteSize: 12,
    file: {}
  }) as any;

describe('createProjectFilesMount', () => {
  beforeEach(() => {
    mocks.loadAttachmentContent.mockReset();
    mocks.loadAttachmentContent.mockImplementation(async (file: { name: string }) =>
      file.name.endsWith('.png')
        ? { kind: 'image', mediaType: 'image/png', data: Uint8Array.from([1, 2]) }
        : { kind: 'text', text: `content of ${file.name}` }
    );
  });

  it('describes each file by its path under /project/files', async () => {
    let { entries } = await createProjectFilesMount({
      files: [record('brief.md', 'text'), record('logo.png', 'image')]
    });

    expect(entries).toEqual([
      {
        id: 'pf_brief.md',
        path: '/project/files/brief.md',
        name: 'brief.md',
        kind: 'text',
        mediaType: 'text/markdown',
        size: 12
      },
      {
        id: 'pf_logo.png',
        path: '/project/files/logo.png',
        name: 'logo.png',
        kind: 'image',
        mediaType: 'image/png',
        size: 12
      }
    ]);
    expect(projectFilePath('x.md')).toBe('/project/files/x.md');
  });

  it('lists files without loading their content', async () => {
    let { fs } = await createProjectFilesMount({
      files: [record('brief.md', 'text'), record('logo.png', 'image')]
    });

    expect((await fs.readdir('/')).sort()).toEqual(['brief.md', 'logo.png']);
    expect(mocks.loadAttachmentContent).not.toHaveBeenCalled();
  });

  it('loads a file the first time it is read', async () => {
    let { fs } = await createProjectFilesMount({ files: [record('brief.md', 'text')] });

    expect(await fs.readFile('/brief.md')).toBe('content of brief.md');
    expect(mocks.loadAttachmentContent).toHaveBeenCalledTimes(1);
  });

  it('is read-only', async () => {
    let { fs } = await createProjectFilesMount({ files: [record('brief.md', 'text')] });

    await expect(fs.writeFile('/brief.md', 'x')).rejects.toMatchObject({ code: 'EROFS' });
    await expect(fs.rm('/brief.md')).rejects.toMatchObject({ code: 'EROFS' });
    await expect(fs.writeFile('/new.md', 'x')).rejects.toMatchObject({ code: 'EROFS' });
  });

  it('mounts an empty folder when the project has no files', async () => {
    let { fs, entries } = await createProjectFilesMount({ files: [] });

    expect(entries).toEqual([]);
    expect(await fs.readdir('/')).toEqual([]);
  });
});

describe('createProjectFileImageLoader', () => {
  let entries = [
    {
      id: 'pf_logo.png',
      path: '/project/files/logo.png',
      name: 'logo.png',
      kind: 'image' as const,
      mediaType: 'image/png',
      size: 2
    },
    {
      id: 'pf_brief.md',
      path: '/project/files/brief.md',
      name: 'brief.md',
      kind: 'text' as const,
      mediaType: 'text/markdown',
      size: 2
    }
  ];

  beforeEach(() => {
    mocks.findFirstOrThrow.mockReset();
    mocks.findFirstOrThrow.mockResolvedValue({ file: {} });
    mocks.loadAttachmentContent.mockReset();
    mocks.loadAttachmentContent.mockResolvedValue({
      kind: 'image',
      mediaType: 'image/png',
      data: Uint8Array.from([9])
    });
  });

  it('loads an image scoped to the project', async () => {
    let load = createProjectFileImageLoader({ entries, assistantProject: { oid: 5n } });

    expect(await load('/project/files/logo.png')).toEqual({
      mediaType: 'image/png',
      data: Uint8Array.from([9])
    });
    expect(mocks.findFirstOrThrow).toHaveBeenCalledWith({
      where: { id: 'pf_logo.png', assistantProjectOid: 5n },
      include: { file: true }
    });
  });

  it('refuses text files and unknown paths without touching the database', async () => {
    let load = createProjectFileImageLoader({ entries, assistantProject: { oid: 5n } });

    await expect(load('/project/files/brief.md')).rejects.toThrow(/not an image/);
    await expect(load('/project/files/missing.png')).rejects.toThrow(/not an image/);
    expect(mocks.findFirstOrThrow).not.toHaveBeenCalled();
  });
});
