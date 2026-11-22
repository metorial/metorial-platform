import { describe, expect, it, vi } from 'vitest';
import { InMemoryFs } from '../sandbox/bash';
import { createAttachmentsMount, createReadOnlyFs } from './mount';
import { createViewAttachmentTool } from './tool';

let mocks = vi.hoisted(() => ({ listForHistory: vi.fn() }));

vi.mock('../../services/attachment', () => ({
  productAssistantConversationAttachmentService: { listForHistory: mocks.listForHistory }
}));
vi.mock('./content', () => ({
  loadAttachmentContent: async (attachment: { name: string }) => ({
    kind: 'text',
    text: `content of ${attachment.name}`
  })
}));
vi.mock('@metorial/db', () => ({ db: {} }));

describe('createReadOnlyFs', () => {
  let build = async () => {
    let inner = new InMemoryFs();
    inner.writeFileLazy('/notes.md', async () => 'hello');

    return createReadOnlyFs(inner, 'the attachments folder');
  };

  it('reads lazily loaded files', async () => {
    let fs = await build();

    expect(await fs.readFile('/notes.md')).toBe('hello');
    expect(await fs.exists('/notes.md')).toBe(true);
    expect(await fs.readdir('/')).toEqual(['notes.md']);
  });

  it('rejects every mutation', async () => {
    let fs = await build();

    await expect(fs.writeFile('/notes.md', 'x')).rejects.toMatchObject({ code: 'EROFS' });
    await expect(fs.appendFile('/notes.md', 'x')).rejects.toMatchObject({ code: 'EROFS' });
    await expect(fs.rm('/notes.md')).rejects.toMatchObject({ code: 'EROFS' });
    await expect(fs.mkdir('/dir')).rejects.toMatchObject({ code: 'EROFS' });
    await expect(fs.mv('/notes.md', '/other.md')).rejects.toMatchObject({ code: 'EROFS' });
    await expect(fs.cp('/notes.md', '/other.md')).rejects.toMatchObject({ code: 'EROFS' });
    expect(await fs.readFile('/notes.md')).toBe('hello');
  });
});

describe('createAttachmentsMount', () => {
  it('serves each attachment at its own path inside the mount', async () => {
    mocks.listForHistory.mockResolvedValue([
      {
        id: 'a1',
        name: 'notes.md',
        kind: 'text',
        mediaType: 'text/markdown',
        byteSize: 5,
        createdByResourceActorOid: 1n
      },
      {
        id: 'a2',
        name: 'other.md',
        kind: 'text',
        mediaType: 'text/markdown',
        byteSize: 5,
        createdByResourceActorOid: 2n
      }
    ]);

    let { fs, entries } = await createAttachmentsMount({
      conversation: {} as any,
      actor: { oid: 1n },
      messageChainIds: []
    });

    expect(entries.map(entry => entry.path)).toEqual(['/attachments/notes.md']);
    expect(await fs.readdir('/')).toEqual(['notes.md']);
    expect(await fs.readFile('/notes.md')).toBe('content of notes.md');
  });
});

describe('createViewAttachmentTool', () => {
  let entries = [
    {
      id: 'a1',
      path: '/attachments/shot.png',
      name: 'shot.png',
      kind: 'image' as const,
      mediaType: 'image/png',
      size: 4
    },
    {
      id: 'a2',
      path: '/attachments/notes.md',
      name: 'notes.md',
      kind: 'text' as const,
      mediaType: 'text/markdown',
      size: 5
    }
  ];
  let view = createViewAttachmentTool({
    entries,
    loadImage: async () => ({ mediaType: 'image/png', data: Uint8Array.from([1, 2, 3, 4]) })
  }) as any;
  let options = { toolCallId: 't1', messages: [] };

  it('returns metadata only from execute', async () => {
    expect(await view.execute({ name: 'shot.png' }, options)).toEqual({
      name: 'shot.png',
      path: '/attachments/shot.png',
      mediaType: 'image/png',
      size: 4
    });
  });

  it('rejects text files and unknown names', async () => {
    await expect(view.execute({ name: 'notes.md' }, options)).rejects.toThrow(/text file/);
    await expect(view.execute({ name: 'missing.png' }, options)).rejects.toThrow(/not found/);
  });

  it('returns the image through toModelOutput', async () => {
    let output = await view.toModelOutput({
      toolCallId: 't1',
      input: { name: 'shot.png' },
      output: {
        name: 'shot.png',
        path: '/attachments/shot.png',
        mediaType: 'image/png',
        size: 4
      }
    });

    expect(output.type).toBe('content');
    expect(output.value[1]).toMatchObject({ type: 'file', mediaType: 'image/png' });
  });

  describe('with project files', () => {
    let projectEntries = [
      {
        id: 'c1',
        path: '/attachments/diagram.png',
        name: 'diagram.png',
        kind: 'image' as const,
        mediaType: 'image/png',
        size: 4
      },
      {
        id: 'p1',
        path: '/project/files/diagram.png',
        name: 'diagram.png',
        kind: 'image' as const,
        mediaType: 'image/png',
        size: 8
      },
      {
        id: 'p2',
        path: '/project/files/logo.png',
        name: 'logo.png',
        kind: 'image' as const,
        mediaType: 'image/png',
        size: 6
      },
      {
        id: 'p3',
        path: '/project/files/spec.md',
        name: 'spec.md',
        kind: 'text' as const,
        mediaType: 'text/markdown',
        size: 3
      }
    ];
    let loaded: string[] = [];
    let projectView = createViewAttachmentTool({
      entries: projectEntries,
      loadImage: async path => {
        loaded.push(path);

        return { mediaType: 'image/png', data: Uint8Array.from([1]) };
      }
    }) as any;

    it('finds files by full path', async () => {
      expect(await projectView.execute({ name: '/project/files/logo.png' }, options)).toEqual({
        name: 'logo.png',
        path: '/project/files/logo.png',
        mediaType: 'image/png',
        size: 6
      });
      expect(
        await projectView.execute({ name: '/attachments/diagram.png' }, options)
      ).toMatchObject({ path: '/attachments/diagram.png' });
    });

    it('resolves a bare name to the conversation attachment first', async () => {
      expect(await projectView.execute({ name: 'diagram.png' }, options)).toMatchObject({
        path: '/attachments/diagram.png'
      });
      expect(await projectView.execute({ name: 'logo.png' }, options)).toMatchObject({
        path: '/project/files/logo.png'
      });
    });

    it('loads the project image by its path and tags the reference with it', async () => {
      let output = await projectView.toModelOutput({
        toolCallId: 't1',
        input: { name: '/project/files/diagram.png' },
        output: {
          name: 'diagram.png',
          path: '/project/files/diagram.png',
          mediaType: 'image/png',
          size: 8
        }
      });

      expect(loaded).toEqual(['/project/files/diagram.png']);
      expect(output.value[0].providerOptions.metorial.attachment).toMatchObject({
        attachmentId: 'p1',
        path: '/project/files/diagram.png'
      });
      expect(output.value[1].providerOptions.metorial.attachmentContent).toBe('p1');
    });

    it('rejects project text files with their path', async () => {
      await expect(
        projectView.execute({ name: '/project/files/spec.md' }, options)
      ).rejects.toThrow(/\/project\/files\/spec.md/);
    });
  });

  it('never needs approval', () => {
    expect(view.needsApproval).toBeUndefined();
  });
});
