import { describe, expect, it, vi } from 'vitest';
import { InMemoryFs } from '../sandbox/bash';
import { createReadOnlyFs } from './mount';
import { createViewAttachmentTool } from './tool';

vi.mock('../../services/attachment', () => ({
  productAssistantConversationAttachmentService: {}
}));
vi.mock('./content', () => ({ loadAttachmentContent: async () => ({}) }));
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
      output: { name: 'shot.png', mediaType: 'image/png', size: 4 }
    });

    expect(output.type).toBe('content');
    expect(output.value[1]).toMatchObject({ type: 'file', mediaType: 'image/png' });
  });

  it('never needs approval', () => {
    expect(view.needsApproval).toBeUndefined();
  });
});
