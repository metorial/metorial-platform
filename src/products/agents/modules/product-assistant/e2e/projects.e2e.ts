import {
  eventually,
  expectServiceError,
  firstPage,
  uniqueId,
  useOrganization
} from '@metorial/e2e';
import { db } from '@metorial/e2e/db';
import { ID } from '@metorial/db';
import type { ResourceActor } from '@metorial/db';
import { createResourceAuthorization } from '@metorial/module-access';
import { assistantAttachmentFilePurposeSlug, fileService } from '@metorial/module-file';
import { skillService } from '@metorial/module-skill';
import { describe, expect, it } from 'vitest';
import {
  productAssistantConversationService,
  productAssistantProjectFileService,
  productAssistantProjectService,
  productAssistantProjectSkillService,
  productAssistantRequestService,
  productAssistantScopedFileService,
  projectFileReferenceEntityType,
  type AssistantAccess
} from '../src';
import {
  projectDescriptionMaxLength,
  projectFilesMax,
  projectFileTextTotalMaxBytes,
  projectInstructionsMaxLength,
  projectNameMaxLength,
  projectsPerActorMax,
  projectSkillsMax
} from '../src/lib/projectLimits';
import {
  createConversation,
  createOutsider,
  loadAssistantFixture,
  type AssistantFixture
} from './_fixtures';

let accessFor = (actor: ResourceActor): AssistantAccess => ({
  authorization: createResourceAuthorization({ restricted: false, resourceActor: actor })
});

let privileged = createResourceAuthorization({ restricted: false });

let deletionTimeoutMs = 60_000;

describe('module-product-assistant: projects', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();

  let scope = (fixture: AssistantFixture, actor: ResourceActor = fixture.resourceActor) => ({
    project: fixture.project,
    instance: fixture.instance,
    actor
  });

  let createProject = async (
    fixture: AssistantFixture,
    input: {
      name?: string;
      description?: string | null;
      instructions?: string | null;
      actor?: ResourceActor;
    } = {}
  ) =>
    await productAssistantProjectService.create({
      ...scope(fixture, input.actor),
      auditScope: fixture.auditScope,
      input: {
        name: input.name ?? uniqueId('project'),
        description: input.description,
        instructions: input.instructions
      }
    });

  let upload = async (
    fixture: AssistantFixture,
    input: {
      name?: string;
      content?: string;
      mimeType?: string;
      actor?: ResourceActor;
    } = {}
  ) => {
    let actor = input.actor ?? fixture.resourceActor;

    return await fileService.createUploadedFile({
      project: fixture.project,
      instance: fixture.instance,
      auditScope: fixture.auditScope,
      purpose: assistantAttachmentFilePurposeSlug,
      file: new Blob([input.content ?? 'project notes'], {
        type: input.mimeType ?? 'text/plain'
      }),
      input: {
        name: input.name ?? `${uniqueId('notes')}.txt`,
        authorization: accessFor(actor).authorization
      }
    });
  };

  let addFile = async (
    fixture: AssistantFixture,
    assistantProjectId: string,
    fileId: string,
    actor: ResourceActor = fixture.resourceActor
  ) =>
    await productAssistantProjectFileService.create({
      ...scope(fixture, actor),
      assistantProjectId,
      access: accessFor(actor),
      auditScope: fixture.auditScope,
      fileId
    });

  let createSkill = async (fixture: AssistantFixture) =>
    await skillService.createSkill({
      project: fixture.project,
      instance: fixture.instance,
      auditScope: fixture.auditScope,
      input: {
        id: await ID.generateId('skill'),
        authorization: privileged,
        name: uniqueId('skill'),
        description: 'Created by the projects e2e suite'
      }
    });

  let attachSkill = async (
    fixture: AssistantFixture,
    assistantProjectId: string,
    skillId: string
  ) =>
    await productAssistantProjectSkillService.attach({
      ...scope(fixture),
      assistantProjectId,
      access: { authorization: privileged },
      auditScope: fixture.auditScope,
      skillId
    });

  let insertScopedFile = async (d: {
    area: 'conversation_workspace' | 'project_workspace' | 'project_memories';
    path: string;
    content: Uint8Array | string;
    assistantProjectOid?: bigint;
    conversationOid?: bigint;
  }) => {
    let content =
      typeof d.content == 'string' ? Buffer.from(d.content) : Buffer.from(d.content);

    return await db.productAssistantScopedFile.create({
      data: {
        id: await ID.generateId('productAssistantScopedFile'),
        area: d.area,
        path: d.path,
        content,
        byteSize: content.length,
        sha256: uniqueId('sha'),
        scopeOid: d.assistantProjectOid ?? d.conversationOid!,
        assistantProjectOid: d.assistantProjectOid,
        conversationOid: d.conversationOid
      }
    });
  };

  describe('crud', () => {
    it('creates, reads, lists, updates and persists a project', async () => {
      let fixture = await loadAssistantFixture(org.ids);

      let created = await createProject(fixture, {
        name: '  Quarterly Planning  ',
        description: 'Planning notes',
        instructions: 'Always answer in bullet points.'
      });

      expect(created).toMatchObject({
        name: 'Quarterly Planning',
        description: 'Planning notes',
        instructions: 'Always answer in bullet points.',
        status: 'active',
        counts: { conversations: 0, files: 0, skills: 0, workspaceFiles: 0, memoryFiles: 0 }
      });
      expect(created.id.length).toBeGreaterThan(0);

      let row = await db.productAssistantProject.findUniqueOrThrow({
        where: { id: created.id }
      });
      expect(row).toMatchObject({
        name: 'Quarterly Planning',
        createdByResourceActorOid: fixture.resourceActor.oid,
        instanceOid: fixture.instance.oid,
        projectOid: fixture.project.oid
      });

      let fetched = await productAssistantProjectService.get({
        ...scope(fixture),
        assistantProjectId: created.id
      });
      expect(fetched.id).toBe(created.id);

      let listed = await firstPage(await productAssistantProjectService.list(scope(fixture)));
      expect(listed.map(item => item.id)).toContain(created.id);

      let updated = await productAssistantProjectService.update({
        ...scope(fixture),
        auditScope: fixture.auditScope,
        assistantProjectId: created.id,
        input: { name: 'Renamed', description: null, instructions: 'New rules' }
      });
      expect(updated).toMatchObject({
        name: 'Renamed',
        description: null,
        instructions: 'New rules'
      });

      let untouched = await productAssistantProjectService.update({
        ...scope(fixture),
        auditScope: fixture.auditScope,
        assistantProjectId: created.id,
        input: { description: 'Back again' }
      });
      expect(untouched).toMatchObject({
        name: 'Renamed',
        description: 'Back again',
        instructions: 'New rules'
      });
    });

    it('normalizes blank description and instructions to null', async () => {
      let fixture = await loadAssistantFixture(org.ids);

      let created = await createProject(fixture, {
        description: '   ',
        instructions: '\n\n  '
      });
      expect(created).toMatchObject({ description: null, instructions: null });

      let withValues = await createProject(fixture, {
        description: 'keep',
        instructions: 'keep'
      });
      let cleared = await productAssistantProjectService.update({
        ...scope(fixture),
        auditScope: fixture.auditScope,
        assistantProjectId: withValues.id,
        input: { description: ' ', instructions: '' }
      });
      expect(cleared).toMatchObject({ description: null, instructions: null });
    });

    it('validates name, description and instructions lengths', async () => {
      let fixture = await loadAssistantFixture(org.ids);

      await expectServiceError(createProject(fixture, { name: '   ' }), 'bad_request');
      await expectServiceError(
        createProject(fixture, { name: 'a'.repeat(projectNameMaxLength + 1) }),
        'bad_request'
      );
      await expectServiceError(
        createProject(fixture, {
          description: 'a'.repeat(projectDescriptionMaxLength + 1)
        }),
        'bad_request'
      );
      await expectServiceError(
        createProject(fixture, {
          instructions: 'a'.repeat(projectInstructionsMaxLength + 1)
        }),
        'bad_request'
      );

      let boundary = await createProject(fixture, {
        name: 'a'.repeat(projectNameMaxLength),
        description: 'a'.repeat(projectDescriptionMaxLength),
        instructions: 'a'.repeat(projectInstructionsMaxLength)
      });
      expect(boundary.instructions).toHaveLength(projectInstructionsMaxLength);

      await expectServiceError(
        productAssistantProjectService.update({
          ...scope(fixture),
          auditScope: fixture.auditScope,
          assistantProjectId: boundary.id,
          input: { name: '' }
        }),
        'bad_request'
      );
    });

    it('enforces the per-actor project cap', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);

      for (let index = 0; index < projectsPerActorMax; index++) {
        await createProject(fixture, { actor, name: `project-${index}` });
      }

      await expectServiceError(createProject(fixture, { actor }), 'bad_request');

      let other = await createOutsider(fixture);
      expect((await createProject(fixture, { actor: other })).status).toBe('active');
    });

    it('returns not_found for unknown ids', async () => {
      let fixture = await loadAssistantFixture(org.ids);

      await expectServiceError(
        productAssistantProjectService.get({
          ...scope(fixture),
          assistantProjectId: 'missing'
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantProjectService.delete({
          ...scope(fixture),
          auditScope: fixture.auditScope,
          assistantProjectId: 'missing'
        }),
        'not_found'
      );
    });
  });

  describe('access', () => {
    it('hides a project from other actors and rejects their writes', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let outsider = await createOutsider(fixture);
      let created = await createProject(fixture);
      let file = await upload(fixture, { actor: outsider });

      await expectServiceError(
        productAssistantProjectService.get({
          ...scope(fixture, outsider),
          assistantProjectId: created.id
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantProjectService.update({
          ...scope(fixture, outsider),
          auditScope: fixture.auditScope,
          assistantProjectId: created.id,
          input: { name: 'Hijacked' }
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantProjectService.delete({
          ...scope(fixture, outsider),
          auditScope: fixture.auditScope,
          assistantProjectId: created.id
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantProjectFileService.list({
          ...scope(fixture, outsider),
          assistantProjectId: created.id
        }),
        'not_found'
      );
      await expectServiceError(addFile(fixture, created.id, file.id, outsider), 'not_found');
      await expectServiceError(
        productAssistantScopedFileService.list({
          ...scope(fixture, outsider),
          assistantProjectId: created.id
        }),
        'not_found'
      );

      let listed = await firstPage(
        await productAssistantProjectService.list(scope(fixture, outsider))
      );
      expect(listed.map(item => item.id)).not.toContain(created.id);

      let row = await db.productAssistantProject.findUniqueOrThrow({
        where: { id: created.id }
      });
      expect(row).toMatchObject({ name: created.name, status: 'active' });
    });

    it('is scoped to the instance', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let other = await loadAssistantFixture(otherOrg.ids);
      let created = await createProject(fixture);

      await expectServiceError(
        productAssistantProjectService.get({
          ...scope(other),
          assistantProjectId: created.id
        }),
        'not_found'
      );

      let listed = await firstPage(await productAssistantProjectService.list(scope(other)));
      expect(listed.map(item => item.id)).not.toContain(created.id);
    });

    it('rejects moving a conversation into another actor project', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let outsider = await createOutsider(fixture);
      let foreign = await createProject(fixture, { actor: outsider });
      let conversation = await createConversation(fixture);

      await expectServiceError(
        productAssistantConversationService.updateAssistantConversation({
          ...scope(fixture),
          conversation,
          input: { assistantProjectId: foreign.id }
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantConversationService.createAssistantConversation({
          ...scope(fixture),
          input: { assistantId: 'test', assistantProjectId: foreign.id }
        }),
        'not_found'
      );
    });
  });

  describe('files', () => {
    it('registers a file, reads its content and records the file reference', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let file = await upload(fixture, { name: 'Brief.md', content: '# Brief' });

      let projectFile = await addFile(fixture, created.id, file.id);

      expect(projectFile).toMatchObject({
        name: 'Brief.md',
        kind: 'text',
        byteSize: 7
      });
      expect(
        await db.fileReference.count({
          where: { entityType: projectFileReferenceEntityType, entityId: projectFile.id }
        })
      ).toBe(1);

      let withContent = await productAssistantProjectFileService.getWithContent({
        ...scope(fixture),
        assistantProjectId: created.id,
        projectFileId: projectFile.id
      });
      expect(withContent.content).toEqual({ encoding: 'utf-8', data: '# Brief' });

      let listed = await firstPage(
        await productAssistantProjectFileService.list({
          ...scope(fixture),
          assistantProjectId: created.id
        })
      );
      expect(listed.map(item => item.id)).toEqual([projectFile.id]);

      let counted = await productAssistantProjectService.get({
        ...scope(fixture),
        assistantProjectId: created.id
      });
      expect(counted.counts.files).toBe(1);
    });

    it('dedupes names within a project', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);

      let first = await addFile(
        fixture,
        created.id,
        (await upload(fixture, { name: 'same.txt' })).id
      );
      let second = await addFile(
        fixture,
        created.id,
        (await upload(fixture, { name: 'same.txt' })).id
      );

      expect(first.name).toBe('same.txt');
      expect(second.name).not.toBe(first.name);
    });

    it('rejects a file registered twice, also across projects and conversations', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let other = await createProject(fixture);
      let file = await upload(fixture);

      await addFile(fixture, created.id, file.id);

      await expectServiceError(addFile(fixture, created.id, file.id), 'conflict');
      await expectServiceError(addFile(fixture, other.id, file.id), 'conflict');
    });

    it("rejects another actor's file and a wrong purpose", async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let outsider = await createOutsider(fixture);
      let created = await createProject(fixture);

      await expectServiceError(
        addFile(fixture, created.id, (await upload(fixture, { actor: outsider })).id),
        'forbidden'
      );

      let generic = await fileService.createUploadedFile({
        project: fixture.project,
        instance: fixture.instance,
        auditScope: fixture.auditScope,
        purpose: 'generic',
        file: new Blob(['plain'], { type: 'text/plain' }),
        input: {
          name: 'generic.txt',
          authorization: accessFor(fixture.resourceActor).authorization
        }
      });
      await expectServiceError(addFile(fixture, created.id, generic.id), 'bad_request');
      expect(
        await db.productAssistantProjectFile.count({
          where: { assistantProject: { id: created.id } }
        })
      ).toBe(0);
    });

    it('enforces the file count cap', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);

      for (let index = 0; index < projectFilesMax; index++) {
        await addFile(
          fixture,
          created.id,
          (await upload(fixture, { name: `file-${index}.txt`, content: `n${index}` })).id
        );
      }

      await expectServiceError(
        addFile(fixture, created.id, (await upload(fixture)).id),
        'bad_request'
      );
    });

    it('enforces the text byte cap', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let chunk = 256 * 1024;
      let fits = projectFileTextTotalMaxBytes / chunk;

      for (let index = 0; index < fits; index++) {
        await addFile(
          fixture,
          created.id,
          (await upload(fixture, { name: `big-${index}.txt`, content: 'a'.repeat(chunk) })).id
        );
      }

      await expectServiceError(
        addFile(fixture, created.id, (await upload(fixture, { content: 'b' })).id),
        'bad_request'
      );
    });

    it('releases the file reference and file when a project file is deleted', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let file = await upload(fixture);
      let projectFile = await addFile(fixture, created.id, file.id);

      await productAssistantProjectFileService.delete({
        ...scope(fixture),
        assistantProjectId: created.id,
        auditScope: fixture.auditScope,
        projectFileId: projectFile.id
      });

      expect(
        await db.fileReference.count({
          where: { entityType: projectFileReferenceEntityType, entityId: projectFile.id }
        })
      ).toBe(0);
      expect(
        await db.productAssistantProjectFile.count({ where: { id: projectFile.id } })
      ).toBe(0);
      expect(await db.fileLink.count({ where: { fileOid: file.oid } })).toBe(0);

      await expectServiceError(
        productAssistantProjectFileService.get({
          ...scope(fixture),
          assistantProjectId: created.id,
          projectFileId: projectFile.id
        }),
        'not_found'
      );
    });
  });

  describe('skills', () => {
    it('attaches, lists as available, rejects duplicates and detaches', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let skill = await createSkill(fixture);

      let attached = await attachSkill(fixture, created.id, skill.id);
      expect(attached).toMatchObject({ available: true, skill: { id: skill.id } });

      await expectServiceError(attachSkill(fixture, created.id, skill.id), 'conflict');

      let listed = await firstPage(
        await productAssistantProjectSkillService.list({
          ...scope(fixture),
          assistantProjectId: created.id,
          access: { authorization: privileged }
        })
      );
      expect(listed.map(item => [item.skill.id, item.available])).toEqual([[skill.id, true]]);

      let counted = await productAssistantProjectService.get({
        ...scope(fixture),
        assistantProjectId: created.id
      });
      expect(counted.counts.skills).toBe(1);

      await productAssistantProjectSkillService.detach({
        ...scope(fixture),
        assistantProjectId: created.id,
        access: { authorization: privileged },
        auditScope: fixture.auditScope,
        projectSkillId: attached.id
      });

      expect(await db.productAssistantProjectSkill.count({ where: { id: attached.id } })).toBe(
        0
      );
      await expectServiceError(
        productAssistantProjectSkillService.detach({
          ...scope(fixture),
          assistantProjectId: created.id,
          auditScope: fixture.auditScope,
          projectSkillId: attached.id
        }),
        'not_found'
      );
    });

    it('reports an archived skill as unavailable', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let skill = await createSkill(fixture);

      await attachSkill(fixture, created.id, skill.id);
      await skillService.archiveSkill({
        project: fixture.project,
        instance: fixture.instance,
        auditScope: fixture.auditScope,
        skill,
        authorization: privileged
      });

      let listed = await firstPage(
        await productAssistantProjectSkillService.list({
          ...scope(fixture),
          assistantProjectId: created.id,
          access: { authorization: privileged }
        })
      );
      expect(listed.map(item => [item.skill.id, item.available])).toEqual([[skill.id, false]]);
    });

    it('enforces the skill count cap and rejects unknown skills', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);

      for (let index = 0; index < projectSkillsMax; index++) {
        await attachSkill(fixture, created.id, (await createSkill(fixture)).id);
      }

      await expectServiceError(
        attachSkill(fixture, created.id, (await createSkill(fixture)).id),
        'bad_request'
      );
      await expectServiceError(attachSkill(fixture, created.id, 'missing'), 'not_found');
    });
  });

  describe('conversations', () => {
    it('creates a conversation in a project and filters the list by project', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let other = await createProject(fixture);

      let inside = await productAssistantConversationService.createAssistantConversation({
        ...scope(fixture),
        input: { assistantId: 'test', assistantProjectId: created.id }
      });
      let outside = await createConversation(fixture);

      expect(inside.assistantProject?.id).toBe(created.id);

      let filtered = await firstPage(
        await productAssistantConversationService.listAssistantConversations({
          ...scope(fixture),
          assistantProjectId: created.id
        })
      );
      expect(filtered.map(item => item.id)).toEqual([inside.id]);

      let empty = await firstPage(
        await productAssistantConversationService.listAssistantConversations({
          ...scope(fixture),
          assistantProjectId: other.id
        })
      );
      expect(empty).toEqual([]);

      let all = await firstPage(
        await productAssistantConversationService.listAssistantConversations(scope(fixture))
      );
      expect(all.map(item => item.id)).toEqual(
        expect.arrayContaining([inside.id, outside.id])
      );

      let counted = await productAssistantProjectService.get({
        ...scope(fixture),
        assistantProjectId: created.id
      });
      expect(counted.counts.conversations).toBe(1);
    });

    it('moves a conversation into, between and out of projects', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let first = await createProject(fixture);
      let second = await createProject(fixture);
      let conversation = await createConversation(fixture, { title: 'Movable' });

      let move = async (assistantProjectId: string | null | undefined) =>
        await productAssistantConversationService.updateAssistantConversation({
          ...scope(fixture),
          conversation,
          input: { assistantProjectId }
        });

      expect((await move(first.id)).assistantProject?.id).toBe(first.id);
      expect((await move(second.id)).assistantProject?.id).toBe(second.id);
      expect((await move(undefined)).assistantProject?.id).toBe(second.id);
      expect((await move(null)).assistantProject).toBeNull();

      let row = await db.productAssistantConversation.findUniqueOrThrow({
        where: { id: conversation.id }
      });
      expect(row.assistantProjectOid).toBeNull();
      await expectServiceError(move('missing'), 'not_found');
    });
  });

  describe('scoped files', () => {
    it('lists, reads and deletes project workspace and memory files', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let projectRow = await db.productAssistantProject.findUniqueOrThrow({
        where: { id: created.id }
      });

      let workspace = await insertScopedFile({
        area: 'project_workspace',
        path: 'notes/plan.md',
        content: '# Plan',
        assistantProjectOid: projectRow.oid
      });
      let memory = await insertScopedFile({
        area: 'project_memories',
        path: 'memory.md',
        content: 'remember this',
        assistantProjectOid: projectRow.oid
      });
      let binary = await insertScopedFile({
        area: 'project_workspace',
        path: 'blob.bin',
        content: Uint8Array.from([0xff, 0xfe, 0x00, 0x01]),
        assistantProjectOid: projectRow.oid
      });

      let service = productAssistantScopedFileService;
      let projectScope = { ...scope(fixture), assistantProjectId: created.id };

      let everything = await firstPage(await service.list(projectScope));
      expect(everything.map(item => item.id).sort()).toEqual(
        [workspace.id, memory.id, binary.id].sort()
      );
      expect(everything.every(item => !('content' in item))).toBe(true);

      let workspaceOnly = await firstPage(
        await service.list({ ...projectScope, area: 'project_workspace' })
      );
      expect(workspaceOnly.map(item => item.id).sort()).toEqual(
        [workspace.id, binary.id].sort()
      );

      let memoriesOnly = await firstPage(
        await service.list({ ...projectScope, area: 'project_memories' })
      );
      expect(memoriesOnly.map(item => item.id)).toEqual([memory.id]);

      let counted = await productAssistantProjectService.get(projectScope);
      expect(counted.counts).toMatchObject({ workspaceFiles: 2, memoryFiles: 1 });

      let text = await service.getContent({ ...projectScope, scopedFileId: workspace.id });
      expect(text.content).toEqual({ encoding: 'utf-8', data: '# Plan' });
      expect(text.scopedFile).toMatchObject({
        path: 'notes/plan.md',
        area: 'project_workspace',
        byteSize: 6
      });

      let bytes = await service.getContent({ ...projectScope, scopedFileId: binary.id });
      expect(bytes.content).toEqual({
        encoding: 'base64',
        data: Buffer.from([0xff, 0xfe, 0x00, 0x01]).toString('base64')
      });

      await service.delete({
        ...projectScope,
        auditScope: fixture.auditScope,
        scopedFileId: memory.id
      });
      expect(await db.productAssistantScopedFile.count({ where: { id: memory.id } })).toBe(0);
      await expectServiceError(
        service.get({ ...projectScope, scopedFileId: memory.id }),
        'not_found'
      );
    });

    it('does not expose scoped files across projects, conversations or actors', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let outsider = await createOutsider(fixture);
      let created = await createProject(fixture);
      let other = await createProject(fixture);
      let projectRow = await db.productAssistantProject.findUniqueOrThrow({
        where: { id: created.id }
      });
      let conversation = await createConversation(fixture);

      let projectFile = await insertScopedFile({
        area: 'project_workspace',
        path: 'a.md',
        content: 'a',
        assistantProjectOid: projectRow.oid
      });
      let conversationFile = await insertScopedFile({
        area: 'conversation_workspace',
        path: 'a.md',
        content: 'a',
        conversationOid: conversation.oid
      });

      await expectServiceError(
        productAssistantScopedFileService.get({
          ...scope(fixture),
          assistantProjectId: other.id,
          scopedFileId: projectFile.id
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantScopedFileService.get({
          ...scope(fixture),
          assistantProjectId: created.id,
          scopedFileId: conversationFile.id
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantScopedFileService.get({
          ...scope(fixture, outsider),
          assistantProjectId: created.id,
          scopedFileId: projectFile.id
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantScopedFileService.getContentForConversation({
          ...scope(fixture, outsider),
          conversation,
          scopedFileId: conversationFile.id
        }),
        'not_found'
      );
    });

    it('lists, reads and deletes conversation workspace files', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let conversation = await createConversation(fixture);
      let other = await createConversation(fixture);

      let mine = await insertScopedFile({
        area: 'conversation_workspace',
        path: 'out/report.txt',
        content: 'report',
        conversationOid: conversation.oid
      });
      let theirs = await insertScopedFile({
        area: 'conversation_workspace',
        path: 'out/report.txt',
        content: 'other',
        conversationOid: other.oid
      });

      let service = productAssistantScopedFileService;
      let conversationScope = { ...scope(fixture), conversation };

      let listed = await firstPage(await service.listForConversation(conversationScope));
      expect(listed.map(item => item.id)).toEqual([mine.id]);

      let content = await service.getContentForConversation({
        ...conversationScope,
        scopedFileId: mine.id
      });
      expect(content.content).toEqual({ encoding: 'utf-8', data: 'report' });

      await expectServiceError(
        service.getContentForConversation({ ...conversationScope, scopedFileId: theirs.id }),
        'not_found'
      );

      await service.deleteForConversation({
        ...conversationScope,
        auditScope: fixture.auditScope,
        scopedFileId: mine.id
      });
      expect(await db.productAssistantScopedFile.count({ where: { id: mine.id } })).toBe(0);
      expect(await db.productAssistantScopedFile.count({ where: { id: theirs.id } })).toBe(1);
    });
  });

  describe('delete', () => {
    it('marks the project deleting, then removes it with its conversations, files and references', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let skill = await createSkill(fixture);

      let conversation = await productAssistantConversationService.createAssistantConversation(
        {
          ...scope(fixture),
          input: { assistantId: 'test', assistantProjectId: created.id }
        }
      );
      let outside = await createConversation(fixture);

      let projectFile = await addFile(
        fixture,
        created.id,
        (await upload(fixture, { name: 'ctx.txt' })).id
      );
      let projectFileRow = await db.productAssistantProjectFile.findUniqueOrThrow({
        where: { id: projectFile.id }
      });
      await attachSkill(fixture, created.id, skill.id);

      let projectRow = await db.productAssistantProject.findUniqueOrThrow({
        where: { id: created.id }
      });
      let scoped = await insertScopedFile({
        area: 'project_workspace',
        path: 'w.md',
        content: 'w',
        assistantProjectOid: projectRow.oid
      });

      let deleted = await productAssistantProjectService.delete({
        ...scope(fixture),
        auditScope: fixture.auditScope,
        assistantProjectId: created.id
      });
      expect(deleted).toMatchObject({
        id: created.id,
        status: 'deleting',
        counts: { conversations: 1, files: 1, skills: 1, workspaceFiles: 1 }
      });

      await eventually(
        async () => {
          expect(await db.productAssistantProject.count({ where: { id: created.id } })).toBe(
            0
          );
        },
        { timeoutMs: deletionTimeoutMs, intervalMs: 250 }
      );

      expect(
        await db.productAssistantConversation.count({ where: { id: conversation.id } })
      ).toBe(0);
      expect(
        await db.productAssistantProjectFile.count({ where: { id: projectFile.id } })
      ).toBe(0);
      expect(
        await db.productAssistantProjectSkill.count({
          where: { assistantProjectOid: projectRow.oid }
        })
      ).toBe(0);
      expect(await db.productAssistantScopedFile.count({ where: { id: scoped.id } })).toBe(0);
      expect(
        await db.fileReference.count({
          where: { entityType: projectFileReferenceEntityType, entityId: projectFile.id }
        })
      ).toBe(0);
      expect(await db.fileLink.count({ where: { fileOid: projectFileRow.fileOid } })).toBe(0);

      expect(await db.productAssistantConversation.count({ where: { id: outside.id } })).toBe(
        1
      );
      expect(await db.skill.count({ where: { id: skill.id } })).toBe(1);
    });

    it('hides a deleting project and its conversations and rejects new messages', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);
      let conversation = await productAssistantConversationService.createAssistantConversation(
        {
          ...scope(fixture),
          input: { assistantId: 'test', assistantProjectId: created.id }
        }
      );

      await db.productAssistantProject.update({
        where: { id: created.id },
        data: { status: 'deleting' }
      });

      await expectServiceError(
        productAssistantProjectService.get({
          ...scope(fixture),
          assistantProjectId: created.id
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantProjectService.update({
          ...scope(fixture),
          auditScope: fixture.auditScope,
          assistantProjectId: created.id,
          input: { name: 'Nope' }
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantProjectFileService.list({
          ...scope(fixture),
          assistantProjectId: created.id
        }),
        'not_found'
      );

      let projects = await firstPage(
        await productAssistantProjectService.list(scope(fixture))
      );
      expect(projects.map(item => item.id)).not.toContain(created.id);

      let conversations = await firstPage(
        await productAssistantConversationService.listAssistantConversations(scope(fixture))
      );
      expect(conversations.map(item => item.id)).not.toContain(conversation.id);

      let row = await db.productAssistantConversation.findUniqueOrThrow({
        where: { id: conversation.id }
      });
      let requestsBefore = await db.productAssistantRequest.count({
        where: { conversationOid: row.oid }
      });
      await expectServiceError(
        productAssistantRequestService.createAssistantRequest({
          ...scope(fixture),
          conversation: row,
          input: { message: { parts: [{ type: 'text', text: 'still there?' }] } }
        }),
        'not_found'
      );
      expect(
        await db.productAssistantRequest.count({ where: { conversationOid: row.oid } })
      ).toBe(requestsBefore);
    });

    it('is idempotent while the project is deleting', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let created = await createProject(fixture);

      await db.productAssistantProject.update({
        where: { id: created.id },
        data: { status: 'deleting' }
      });

      let again = await productAssistantProjectService.delete({
        ...scope(fixture),
        auditScope: fixture.auditScope,
        assistantProjectId: created.id
      });
      expect(again).toMatchObject({ id: created.id, status: 'deleting' });

      await eventually(
        async () => {
          expect(await db.productAssistantProject.count({ where: { id: created.id } })).toBe(
            0
          );
        },
        { timeoutMs: deletionTimeoutMs, intervalMs: 250 }
      );

      await expectServiceError(
        productAssistantProjectService.delete({
          ...scope(fixture),
          auditScope: fixture.auditScope,
          assistantProjectId: created.id
        }),
        'not_found'
      );
    });
  });
});
