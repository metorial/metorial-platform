import { expectServiceError, firstPage, uniqueId, useOrganization } from '@metorial/e2e';
import { db } from '@metorial/e2e/db';
import type { ResourceActor } from '@metorial/db';
import {
  accessTagService,
  createResourceAuthorization,
  type RestrictedResourceActor
} from '@metorial/module-access';
import { assistantAttachmentFilePurposeSlug, fileService } from '@metorial/module-file';
import { describe, expect, it } from 'vitest';
import {
  attachmentReferenceEntityType,
  attachmentsPerConversationMax,
  attachmentsPerMessageMax,
  attachmentTextTotalMaxBytes,
  productAssistantConversationAttachmentService,
  productAssistantRequestService,
  type AssistantAccess
} from '../src';
import {
  createConversation,
  createOutsider,
  loadAssistantFixture,
  waitForSettledRequest,
  type AssistantFixture
} from './_fixtures';

let pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

let accessFor = (actor: ResourceActor): AssistantAccess => ({
  authorization: createResourceAuthorization({ restricted: false, resourceActor: actor })
});

describe('module-product-assistant: conversation attachments', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();

  let upload = async (
    fixture: AssistantFixture,
    input: {
      name?: string;
      content?: Uint8Array | string;
      mimeType?: string;
      purpose?: string;
      actor?: ResourceActor;
    } = {}
  ) => {
    let actor = input.actor ?? fixture.resourceActor;

    return await fileService.createUploadedFile({
      project: fixture.project,
      instance: fixture.instance,
      auditScope: fixture.auditScope,
      purpose: input.purpose ?? assistantAttachmentFilePurposeSlug,
      file: new Blob([(input.content ?? 'hello from the e2e suite') as BlobPart], {
        type: input.mimeType ?? 'text/plain'
      }),
      input: {
        name: input.name ?? `${uniqueId('notes')}.txt`,
        authorization: accessFor(actor).authorization
      }
    });
  };

  let scope = (
    fixture: AssistantFixture,
    conversation: Awaited<ReturnType<typeof createConversation>>,
    actor: ResourceActor = fixture.resourceActor
  ) => ({
    project: fixture.project,
    instance: fixture.instance,
    actor,
    conversation
  });

  let register = async (
    fixture: AssistantFixture,
    conversation: Awaited<ReturnType<typeof createConversation>>,
    fileId: string,
    actor: ResourceActor = fixture.resourceActor
  ) =>
    await productAssistantConversationAttachmentService.create({
      ...scope(fixture, conversation, actor),
      access: accessFor(actor),
      auditScope: fixture.auditScope,
      fileId
    });

  it('registers an uploaded text file as the owner and returns its content', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let file = await upload(fixture, { name: 'Release Notes.md', content: '# Notes' });

    let attachment = await register(fixture, conversation, file.id);

    expect(attachment).toMatchObject({
      kind: 'text',
      name: 'Release Notes.md',
      byteSize: 7,
      conversationOid: conversation.oid,
      createdByResourceActorOid: fixture.resourceActor.oid
    });
    expect(attachment.sha256).toMatch(/^[0-9a-f]{64}$/);

    let reference = await db.fileReference.findFirstOrThrow({
      where: { entityType: attachmentReferenceEntityType, entityId: attachment.id }
    });
    expect(reference).toBeTruthy();

    let loaded = await productAssistantConversationAttachmentService.getWithContent({
      ...scope(fixture, conversation),
      attachmentId: attachment.id
    });
    expect(loaded.content).toEqual({ encoding: 'utf-8', data: '# Notes' });

    let listed = await firstPage(
      await productAssistantConversationAttachmentService.list(scope(fixture, conversation))
    );
    expect(listed.map(item => item.id)).toEqual([attachment.id]);
  });

  it('registers an image and returns base64 content', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let file = await upload(fixture, {
      name: 'shot.png',
      content: pngBytes,
      mimeType: 'image/png'
    });

    let attachment = await register(fixture, conversation, file.id);
    expect(attachment).toMatchObject({ kind: 'image', mediaType: 'image/png' });

    let loaded = await productAssistantConversationAttachmentService.getWithContent({
      ...scope(fixture, conversation),
      attachmentId: attachment.id
    });
    expect(loaded.content).toEqual({
      encoding: 'base64',
      data: Buffer.from(pngBytes).toString('base64')
    });
  });

  it('dedupes names within a conversation', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);

    let first = await register(
      fixture,
      conversation,
      (await upload(fixture, { name: 'same.txt' })).id
    );
    let second = await register(
      fixture,
      conversation,
      (await upload(fixture, { name: 'same.txt' })).id
    );

    expect(first.name).toBe('same.txt');
    expect(second.name).not.toBe(first.name);
  });

  it("rejects another actor's file", async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let outsider = await createOutsider(fixture);
    let conversation = await createConversation(fixture);
    let foreign = await upload(fixture, { actor: outsider });

    await expectServiceError(register(fixture, conversation, foreign.id), 'forbidden');
    expect(
      await db.productAssistantConversationAttachment.count({
        where: { conversationOid: conversation.oid }
      })
    ).toBe(0);
  });

  it('rejects a file with the wrong purpose and an unsupported file', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);

    await expectServiceError(
      register(fixture, conversation, (await upload(fixture, { purpose: 'generic' })).id),
      'bad_request'
    );
    await expectServiceError(
      register(
        fixture,
        conversation,
        (
          await upload(fixture, {
            name: 'archive.zip',
            content: Uint8Array.from([0x50, 0x4b, 3, 4]),
            mimeType: 'application/zip'
          })
        ).id
      ),
      'bad_request'
    );
  });

  it('rejects registering the same file twice', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let other = await createConversation(fixture);
    let file = await upload(fixture);

    await register(fixture, conversation, file.id);

    await expectServiceError(register(fixture, conversation, file.id), 'conflict');
    await expectServiceError(register(fixture, other, file.id), 'conflict');
  });

  it('rejects a conversation the actor is not part of', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let outsider = await createOutsider(fixture);
    let conversation = await createConversation(fixture);
    let file = await upload(fixture, { actor: outsider });

    await expectServiceError(register(fixture, conversation, file.id, outsider), 'not_found');
  });

  it('works the same for a restricted consumer-style actor', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let actor = await createOutsider(fixture);
    let accessTag = await accessTagService.createAccessTag({ instance: fixture.instance });
    let access: AssistantAccess = {
      authorization: {
        type: 'restricted',
        resourceActor: actor as RestrictedResourceActor,
        accessTags: [{ accessTagOid: accessTag.oid }]
      },
      accessTags: [{ accessTagOid: accessTag.oid }]
    };

    let conversation = await createConversation(fixture, { actor });
    let file = await fileService.createUploadedFile({
      project: fixture.project,
      instance: fixture.instance,
      auditScope: fixture.auditScope,
      purpose: assistantAttachmentFilePurposeSlug,
      file: new Blob(['consumer notes'], { type: 'text/plain' }),
      input: { name: 'consumer.txt', authorization: access.authorization }
    });

    let attachment = await productAssistantConversationAttachmentService.create({
      ...scope(fixture, conversation, actor),
      access,
      auditScope: fixture.auditScope,
      fileId: file.id
    });
    expect(attachment).toMatchObject({ name: 'consumer.txt', kind: 'text' });

    let foreign = await upload(fixture);
    await expectServiceError(
      productAssistantConversationAttachmentService.create({
        ...scope(fixture, conversation, actor),
        access,
        auditScope: fixture.auditScope,
        fileId: foreign.id
      }),
      'forbidden'
    );
  });

  it('is scoped to the instance', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let other = await loadAssistantFixture(otherOrg.ids);
    let conversation = await createConversation(fixture);
    let attachment = await register(fixture, conversation, (await upload(fixture)).id);

    await expectServiceError(
      productAssistantConversationAttachmentService.get({
        ...scope(other, conversation, other.resourceActor),
        attachmentId: attachment.id
      }),
      'not_found'
    );
  });

  it('enforces the per-conversation count cap and per-message cap', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let ids: string[] = [];

    for (let index = 0; index < attachmentsPerConversationMax; index++) {
      let attachment = await register(
        fixture,
        conversation,
        (await upload(fixture, { name: `file-${index}.txt`, content: `n${index}` })).id
      );
      ids.push(attachment.id);
    }

    await expectServiceError(
      register(fixture, conversation, (await upload(fixture)).id),
      'bad_request'
    );

    await expectServiceError(
      productAssistantConversationAttachmentService.resolveForMessage({
        ...scope(fixture, conversation),
        attachmentIds: ids.slice(0, attachmentsPerMessageMax + 1)
      }),
      'bad_request'
    );
    let resolved = await productAssistantConversationAttachmentService.resolveForMessage({
      ...scope(fixture, conversation),
      attachmentIds: ids.slice(0, attachmentsPerMessageMax)
    });
    expect(resolved.map(item => item.id)).toEqual(ids.slice(0, attachmentsPerMessageMax));
  });

  it('enforces the per-conversation text byte cap', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let chunk = 256 * 1024;
    let fits = attachmentTextTotalMaxBytes / chunk;

    for (let index = 0; index < fits; index++) {
      await register(
        fixture,
        conversation,
        (await upload(fixture, { name: `big-${index}.txt`, content: 'a'.repeat(chunk) })).id
      );
    }

    await expectServiceError(
      register(fixture, conversation, (await upload(fixture, { content: 'b' })).id),
      'bad_request'
    );

    let image = await register(
      fixture,
      conversation,
      (await upload(fixture, { name: 'img.png', content: pngBytes, mimeType: 'image/png' })).id
    );
    expect(image.kind).toBe('image');
  });

  it('rejects foreign, duplicate and unknown ids when resolving for a message', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let other = await createConversation(fixture);
    let mine = await register(fixture, conversation, (await upload(fixture)).id);
    let elsewhere = await register(fixture, other, (await upload(fixture)).id);

    let resolve = (attachmentIds: string[]) =>
      productAssistantConversationAttachmentService.resolveForMessage({
        ...scope(fixture, conversation),
        attachmentIds
      });

    await expectServiceError(resolve([mine.id, mine.id]), 'bad_request');
    await expectServiceError(resolve([elsewhere.id]), 'not_found');
    await expectServiceError(resolve(['missing']), 'not_found');
  });

  it('stores a message with an attachment reference and no content', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let attachment = await register(
      fixture,
      conversation,
      (await upload(fixture, { name: 'secret.txt', content: 'TOP-SECRET-BYTES' })).id
    );

    let sent = await productAssistantRequestService.createAssistantRequest({
      project: fixture.project,
      instance: fixture.instance,
      actor: fixture.resourceActor,
      conversation,
      input: {
        message: {
          parts: [
            { type: 'text', text: 'see attached' },
            { type: 'attachment', attachmentId: attachment.id }
          ]
        }
      }
    });
    await waitForSettledRequest(sent.request.id);

    let message = await db.productAssistantMessage.findFirstOrThrow({
      where: { requestOid: sent.request.oid, type: 'user' }
    });
    let stored = JSON.stringify(message.serialized) + JSON.stringify(message.state);

    expect(stored).toContain(attachment.id);
    expect(stored).toContain('secret.txt');
    expect(stored).not.toContain('TOP-SECRET-BYTES');
  });

  it('releases the file reference and link when deleted', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let file = await upload(fixture);
    let attachment = await register(fixture, conversation, file.id);

    expect(
      await db.fileReference.count({
        where: { entityType: attachmentReferenceEntityType, entityId: attachment.id }
      })
    ).toBe(1);

    await productAssistantConversationAttachmentService.delete({
      ...scope(fixture, conversation),
      auditScope: fixture.auditScope,
      attachmentId: attachment.id
    });

    expect(
      await db.fileReference.count({
        where: { entityType: attachmentReferenceEntityType, entityId: attachment.id }
      })
    ).toBe(0);
    expect(
      await db.productAssistantConversationAttachment.count({ where: { id: attachment.id } })
    ).toBe(0);
    expect(await db.fileLink.count({ where: { fileOid: file.oid } })).toBe(0);

    await expectServiceError(
      productAssistantConversationAttachmentService.get({
        ...scope(fixture, conversation),
        attachmentId: attachment.id
      }),
      'not_found'
    );
  });

  it('frees capacity when an attachment is deleted', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let first = await register(fixture, conversation, (await upload(fixture)).id);

    await productAssistantConversationAttachmentService.delete({
      ...scope(fixture, conversation),
      auditScope: fixture.auditScope,
      attachmentId: first.id
    });

    let again = await register(
      fixture,
      conversation,
      (await upload(fixture, { name: first.name })).id
    );
    expect(again.name).toBe(first.name);
  });
});
