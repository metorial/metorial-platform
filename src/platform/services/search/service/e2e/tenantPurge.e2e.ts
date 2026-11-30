import { eventually, uniqueId } from '@lowerdeck/testing-tools';
import { describe, expect, it } from 'vitest';
import { voyager } from './client';
import {
  createSourceWithIndex,
  expectSearchToFind,
  indexRecord,
  uniqueWord
} from './fixtures';

let setup = async () => {
  let { source, index } = await createSourceWithIndex();
  return { target: { sourceId: source.id, indexId: index.id } };
};

describe('voyager tenant purge', () => {
  it('returns deleted for an unknown tenant', async () => {
    await expect(voyager.tenant.purge({ tenantId: uniqueId('missing') })).resolves.toEqual({
      status: 'deleted'
    });
  });

  it('removes the tenant from records and refuses to recreate it', async () => {
    let { target } = await setup();
    let word = uniqueWord();
    let doomedTenant = uniqueId('tenant');
    let otherTenant = uniqueId('tenant');

    let owned = await indexRecord(target, { body: word, tenantIds: [doomedTenant] });
    let shared = await indexRecord(target, {
      body: word,
      tenantIds: [doomedTenant, otherTenant]
    });
    let global = await indexRecord(target, { body: word });
    await expectSearchToFind(
      target,
      word,
      [owned.documentId, shared.documentId, global.documentId],
      {
        tenantId: doomedTenant
      }
    );

    await expect(voyager.tenant.purge({ tenantId: doomedTenant })).resolves.toEqual({
      status: 'deleting'
    });

    await eventually(async () => {
      expect(await voyager.tenant.purge({ tenantId: doomedTenant })).toEqual({
        status: 'deleted'
      });
    });

    await expectSearchToFind(target, word, [shared.documentId, global.documentId], {
      tenantId: otherTenant
    });
    await expectSearchToFind(target, word, [global.documentId], { tenantId: doomedTenant });

    await expect(voyager.tenant.get({ tenantId: doomedTenant })).rejects.toThrow(
      'tenant has been deleted'
    );
    await expect(voyager.tenant.upsert({ identifier: doomedTenant })).rejects.toThrow(
      'tenant has been deleted'
    );
    await expect(
      indexRecord(target, { body: word, tenantIds: [doomedTenant] })
    ).rejects.toThrow('tenant has been deleted');
  });
});
