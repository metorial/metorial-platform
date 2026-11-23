import { eventually, rejectionOf, uniqueId, useOrganization } from '@metorial/e2e';
import { db, loadOrganizationFixture } from '@metorial/e2e/db';
import { describe, expect, it } from 'vitest';
import {
  fileExpirationSingleQueue,
  fileLinkService,
  fileService,
  getCargoFileContent,
  getCargoFileSignedDownload,
  registerFileContentDelegate
} from '../src';
import { scopeOf } from './_fixtures';

let delegatorKey = uniqueId('e2e-delegate');

let readText = async (content: unknown) =>
  await new Response(content as ReadableStream).text();

describe('module-file delegated files', () => {
  let org = useOrganization();

  it('streams delegated content generated on download and expires the file', async () => {
    await registerFileContentDelegate({
      key: delegatorKey,
      resolve: async ({ ref }) => ({
        type: 'stream',
        mimeType: 'text/csv',
        stream: new Response(`id\n${(ref as { value: string }).value}\n`).body!
      })
    });

    let fixture = await loadOrganizationFixture(org.ids);
    let value = uniqueId('row');
    let expiresAt = new Date(Date.now() + 60 * 60_000);

    let file = await fileService.createDelegatedFile({
      ...scopeOf(fixture),
      purpose: 'ai_gateway_export',
      delegatorKey,
      delegatorRef: { value },
      input: { name: 'export.csv', mimeType: 'text/csv', size: 0, expiresAt }
    });
    let link = await fileLinkService.createFileLink({
      ...scopeOf(fixture),
      file,
      input: { expiresAt }
    });

    expect(file).toMatchObject({ isReadOnly: true, storeId: '' });

    let downloaded = await getCargoFileContent({ fileId: file.id, key: link.key });
    expect(downloaded).toMatchObject({
      type: 'content',
      metadata: { contentType: 'text/csv', source: 'delegate' }
    });
    expect(await readText(downloaded.type == 'content' && downloaded.content)).toBe(
      `id\n${value}\n`
    );

    expect(await getCargoFileSignedDownload({ fileId: file.id, key: link.key })).toBeNull();

    await db.file.update({
      where: { oid: file.oid },
      data: { expiresAt: new Date(Date.now() - 1000) }
    });
    await fileExpirationSingleQueue.add({ fileId: file.id }, { id: file.id });

    await eventually(async () =>
      expect((await db.file.findUniqueOrThrow({ where: { oid: file.oid } })).status).toBe(
        'deleted'
      )
    );
    expect(await db.fileLink.count({ where: { fileOid: file.oid } })).toBe(0);

    await rejectionOf(getCargoFileContent({ fileId: file.id, key: link.key }));
  });
});
