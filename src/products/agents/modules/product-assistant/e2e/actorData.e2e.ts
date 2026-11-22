import { expectServiceError, firstPage, uniqueId, useOrganization } from '@metorial/e2e';
import type { ProductAssistantConversation, ResourceActor } from '@metorial/db';
import { db } from '@metorial/e2e/db';
import { Fabric } from '@metorial/fabric';
import { describe, expect, it } from 'vitest';
import {
  productAssistantActorPreferenceService,
  productAssistantConversationService,
  productAssistantProjectService,
  productAssistantScopedFileService
} from '../src';
import {
  areaFileMaxBytes,
  conversationScratchMaxBytes,
  createActorWorkspace
} from '../src/lib/actorWorkspace';
import {
  createConversation,
  createOutsider,
  getTestAssistant,
  loadAssistantFixture,
  type AssistantFixture
} from './_fixtures';

describe('module-product-assistant: actor data', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();
  let retentionOrg = useOrganization();

  let setup = async (fixture: AssistantFixture) => ({
    assistant: await getTestAssistant(fixture),
    actor: fixture.resourceActor
  });

  let seedMemory = async (fixture: AssistantFixture, path: string, content: string) => {
    let { workspace } = await newWorkspace(fixture);
    await workspace.memoriesFs.writeFile(path, content);
    await workspace.commit();

    return await db.productAssistantScopedFile.findFirstOrThrow({
      where: {
        area: 'personal_memories',
        resourceActorOid: fixture.resourceActor.oid,
        path
      }
    });
  };

  let newWorkspace = async (
    fixture: AssistantFixture,
    d: {
      actor?: ResourceActor;
      conversation?: ProductAssistantConversation;
      assistantProject?: { oid: bigint } | null;
    } = {}
  ) => {
    let actor = d.actor ?? fixture.resourceActor;
    let conversation = d.conversation ?? (await createConversation(fixture, { actor }));

    return {
      conversation,
      workspace: await createActorWorkspace({
        actor,
        conversation,
        assistantProject: d.assistantProject
      })
    };
  };

  let memoryRows = async (actor: ResourceActor) =>
    await db.productAssistantScopedFile.findMany({
      where: { area: 'personal_memories', resourceActorOid: actor.oid },
      orderBy: { path: 'asc' }
    });

  let scratchRows = async (conversation: ProductAssistantConversation) =>
    await db.productAssistantScopedFile.findMany({
      where: { area: 'conversation_workspace', scopeOid: conversation.oid },
      orderBy: { path: 'asc' }
    });

  describe('preferences', () => {
    it('defaults to ask without a stored row', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let { assistant } = await setup(fixture);
      let actor = await createOutsider(fixture);

      let preference = await productAssistantActorPreferenceService.get({ assistant, actor });
      expect(preference).toEqual({ writeApproval: 'ask', updatedAt: null });
      expect(
        await db.productAssistantActorPreference.count({
          where: { assistantOid: assistant.oid, resourceActorOid: actor.oid }
        })
      ).toBe(0);
    });

    it('updates the preference, keeps one row per actor and fires the audit events', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let { assistant } = await setup(fixture);
      let actor = await createOutsider(fixture);
      let other = await createOutsider(fixture);

      let after: any[] = [];
      let stop = Fabric.listen('assistant.preference.updated:after', event => {
        after.push(event);
      });

      try {
        let updated = await productAssistantActorPreferenceService.update({
          assistant,
          actor,
          writeApproval: 'allow_all',
          auditScope: fixture.auditScope
        });
        expect(updated.writeApproval).toBe('allow_all');

        await productAssistantActorPreferenceService.update({
          assistant,
          actor,
          writeApproval: 'ask',
          auditScope: fixture.auditScope
        });
        await productAssistantActorPreferenceService.update({
          assistant,
          actor,
          writeApproval: 'allow_all',
          auditScope: fixture.auditScope
        });
      } finally {
        stop();
      }

      expect(
        after.map(event => [event.previousWriteApproval, event.preference.writeApproval])
      ).toEqual([
        ['ask', 'allow_all'],
        ['allow_all', 'ask'],
        ['ask', 'allow_all']
      ]);
      expect(
        await db.productAssistantActorPreference.count({
          where: { assistantOid: assistant.oid, resourceActorOid: actor.oid }
        })
      ).toBe(1);
      expect(
        (await productAssistantActorPreferenceService.get({ assistant, actor })).writeApproval
      ).toBe('allow_all');
      expect(
        (await productAssistantActorPreferenceService.get({ assistant, actor: other }))
          .writeApproval
      ).toBe('ask');
    });
  });

  describe('conversation write approval grant', () => {
    it('sets and clears the grant', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let conversation = await createConversation(fixture);
      expect(conversation.writeApprovalGrant).toBeNull();

      await productAssistantConversationService.setWriteApprovalGrant({
        conversation,
        grant: 'allow_all'
      });
      expect(
        (
          await db.productAssistantConversation.findUniqueOrThrow({
            where: { id: conversation.id }
          })
        ).writeApprovalGrant
      ).toBe('allow_all');

      await productAssistantConversationService.setWriteApprovalGrant({
        conversation,
        grant: null
      });
      expect(
        (
          await db.productAssistantConversation.findUniqueOrThrow({
            where: { id: conversation.id }
          })
        ).writeApprovalGrant
      ).toBeNull();
    });
  });

  describe('personal memories', () => {
    it('lists memories without content and returns content on get', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);
      let { workspace } = await newWorkspace(fixture, { actor });
      let name = `${uniqueId('note')}.md`;

      await workspace.memoriesFs.writeFile(`/${name}`, 'remember this');
      await workspace.workspaceFs.writeFile(`/${name}`, 'draft');
      await workspace.commit();

      let [memory] = await memoryRows(actor);

      let listed = await firstPage(
        await productAssistantScopedFileService.listForActor({ actor })
      );
      expect(listed.map(file => [file.id, file.area, file.path])).toEqual([
        [memory!.id, 'personal_memories', `/${name}`]
      ]);
      for (let file of listed) expect('content' in file).toBe(false);

      let { scopedFile, content } = await productAssistantScopedFileService.getContentForActor(
        {
          actor,
          scopedFileId: memory!.id
        }
      );
      expect(scopedFile).toMatchObject({
        id: memory!.id,
        area: 'personal_memories',
        path: `/${name}`,
        byteSize: 13,
        version: 1
      });
      expect('content' in scopedFile).toBe(false);
      expect(content).toEqual({ encoding: 'utf-8', data: 'remember this' });
    });

    it('stores personal memory as an actor-owned scoped file', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);
      let { workspace } = await newWorkspace(fixture, { actor });

      await workspace.memoriesFs.writeFile('/MEMORY.md', '- prefers tables');
      await workspace.commit();

      let rows = await memoryRows(actor);
      expect(
        rows.map(row => [
          row.path,
          row.scopeOid,
          row.resourceActorOid,
          row.conversationOid,
          row.assistantProjectOid
        ])
      ).toEqual([['/MEMORY.md', actor.oid, actor.oid, null, null]]);
    });

    it('deletes a memory, fires audit events without content and leaves the others', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let doomed = await seedMemory(fixture, `/${uniqueId('doomed')}.md`, 'secret');
      let kept = await seedMemory(fixture, `/${uniqueId('kept')}.md`, 'keep');
      let actor = fixture.resourceActor;

      let events: any[] = [];
      let stopBefore = Fabric.listen('assistant.memory.scoped_file.deleted:before', event => {
        events.push(['before', event]);
      });
      let stopAfter = Fabric.listen('assistant.memory.scoped_file.deleted:after', event => {
        events.push(['after', event]);
      });

      try {
        let deleted = await productAssistantScopedFileService.deleteForActor({
          actor,
          scopedFileId: doomed.id,
          auditScope: fixture.auditScope
        });
        expect(deleted).toMatchObject({ id: doomed.id, area: 'personal_memories' });
        expect('content' in deleted).toBe(false);
      } finally {
        stopBefore();
        stopAfter();
      }

      expect(events.map(([phase]) => phase)).toEqual(['before', 'after']);
      for (let [, event] of events) {
        expect(event.scopedFile).toEqual({
          id: doomed.id,
          area: 'personal_memories',
          path: doomed.path,
          byteSize: 6,
          version: 1
        });
        expect(event.actor.oid).toBe(actor.oid);
      }

      expect(
        await db.productAssistantScopedFile.findUnique({ where: { id: doomed.id } })
      ).toBeNull();
      expect(
        await db.productAssistantScopedFile.findUnique({ where: { id: kept.id } })
      ).not.toBeNull();

      await expectServiceError(
        productAssistantScopedFileService.getContentForActor({
          actor,
          scopedFileId: doomed.id
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantScopedFileService.deleteForActor({
          actor,
          scopedFileId: doomed.id,
          auditScope: fixture.auditScope
        }),
        'not_found'
      );
    });

    it('does not expose or delete memories of other actors or organizations', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = fixture.resourceActor;
      let memory = await seedMemory(fixture, `/${uniqueId('private')}.md`, 'mine');
      let outsider = await createOutsider(fixture);

      await expectServiceError(
        productAssistantScopedFileService.getContentForActor({
          actor: outsider,
          scopedFileId: memory.id
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantScopedFileService.deleteForActor({
          actor: outsider,
          scopedFileId: memory.id,
          auditScope: fixture.auditScope
        }),
        'not_found'
      );
      expect(
        await firstPage(
          await productAssistantScopedFileService.listForActor({ actor: outsider })
        )
      ).toEqual([]);
      expect(
        (await firstPage(await productAssistantScopedFileService.listForActor({ actor }))).map(
          file => file.id
        )
      ).toContain(memory.id);

      let otherFixture = await loadAssistantFixture(otherOrg.ids);
      await expectServiceError(
        productAssistantScopedFileService.getContentForActor({
          actor: otherFixture.resourceActor,
          scopedFileId: memory.id
        }),
        'not_found'
      );
      await expectServiceError(
        productAssistantScopedFileService.deleteForActor({
          actor: otherFixture.resourceActor,
          scopedFileId: memory.id,
          auditScope: otherFixture.auditScope
        }),
        'not_found'
      );
      expect(
        await db.productAssistantScopedFile.findUnique({ where: { id: memory.id } })
      ).not.toBeNull();
    });

    it('never serves conversation or project files through the memory endpoints', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);
      let assistantProject = await productAssistantProjectService.create({
        project: fixture.project,
        instance: fixture.instance,
        actor,
        auditScope: fixture.auditScope,
        input: { name: uniqueId('project') }
      });

      let { conversation, workspace } = await newWorkspace(fixture, {
        actor,
        assistantProject
      });
      await workspace.workspaceFs.writeFile('/scratch.md', 'scratch');
      await workspace.projectWorkspaceFs!.writeFile('/plan.md', 'plan');
      await workspace.projectMemoriesFs!.writeFile('/MEMORY.md', 'project');
      await workspace.commit();

      expect(
        await firstPage(await productAssistantScopedFileService.listForActor({ actor }))
      ).toEqual([]);

      let others = await db.productAssistantScopedFile.findMany({
        where: {
          OR: [
            { scopeOid: conversation.oid, area: 'conversation_workspace' },
            {
              scopeOid: assistantProject.oid,
              area: { in: ['project_workspace', 'project_memories'] }
            }
          ]
        }
      });
      expect(others).toHaveLength(3);

      for (let other of others) {
        await expectServiceError(
          productAssistantScopedFileService.getContentForActor({
            actor,
            scopedFileId: other.id
          }),
          'not_found'
        );
        await expectServiceError(
          productAssistantScopedFileService.deleteForActor({
            actor,
            scopedFileId: other.id,
            auditScope: fixture.auditScope
          }),
          'not_found'
        );
      }
    });
  });

  describe('workspace', () => {
    it('keeps personal memory across conversations and scratch files per conversation', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);
      let first = await newWorkspace(fixture, { actor });

      await first.workspace.workspaceFs.mkdir('/reports', { recursive: true });
      await first.workspace.workspaceFs.writeFile('/reports/q1.md', 'numbers');
      await first.workspace.memoriesFs.writeFile('/MEMORY.md', '- prefers tables');
      expect(await first.workspace.commit()).toEqual({ warnings: [] });

      let again = await newWorkspace(fixture, { actor, conversation: first.conversation });
      expect(await again.workspace.workspaceFs.readFile('/reports/q1.md')).toBe('numbers');
      expect(await again.workspace.readMemoryIndex()).toBe('- prefers tables');

      let other = await newWorkspace(fixture, { actor });
      expect(await other.workspace.workspaceFs.exists('/reports/q1.md')).toBe(false);
      expect(await other.workspace.readMemoryIndex()).toBe('- prefers tables');

      let stranger = await newWorkspace(fixture);
      expect(await stranger.workspace.workspaceFs.exists('/reports/q1.md')).toBe(false);
      expect(await stranger.workspace.readMemoryIndex()).toBeUndefined();

      expect((await memoryRows(actor)).map(row => row.path)).toEqual(['/MEMORY.md']);
      let rows = await scratchRows(first.conversation);
      expect(
        rows.map(row => [row.path, row.conversationOid, row.assistantProjectOid])
      ).toEqual([['/reports/q1.md', first.conversation.oid, null]]);
    });

    it('bumps the version only for changed files and deletes removed files', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);
      let { conversation, workspace } = await newWorkspace(fixture, { actor });

      await workspace.workspaceFs.writeFile('/a.txt', 'one');
      await workspace.workspaceFs.writeFile('/b.txt', 'two');
      await workspace.commit();

      await workspace.workspaceFs.writeFile('/a.txt', 'changed');
      await workspace.workspaceFs.rm('/b.txt');
      await workspace.commit();
      await workspace.commit();

      let rows = await scratchRows(conversation);
      expect(rows.map(row => [row.path, row.version, row.byteSize])).toEqual([
        ['/a.txt', 2, 7]
      ]);
      expect(rows[0]!.sha256).toHaveLength(64);
    });

    it('lets the last writer win and reports what it replaced', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);
      let { conversation, workspace: seed } = await newWorkspace(fixture, { actor });

      await seed.workspaceFs.writeFile('/shared.txt', 'base');
      await seed.workspaceFs.writeFile('/gone.txt', 'base');
      await seed.commit();

      let one = (await newWorkspace(fixture, { actor, conversation })).workspace;
      let two = (await newWorkspace(fixture, { actor, conversation })).workspace;

      await one.workspaceFs.writeFile('/shared.txt', 'from one');
      await one.workspaceFs.rm('/gone.txt');
      await one.workspaceFs.writeFile('/new.txt', 'from one');
      expect(await one.commit()).toEqual({ warnings: [] });

      await two.workspaceFs.writeFile('/shared.txt', 'from two');
      await two.workspaceFs.writeFile('/gone.txt', 'edited by two');
      await two.workspaceFs.writeFile('/new.txt', 'from two');
      let { warnings } = await two.commit();

      expect(warnings).toHaveLength(3);
      expect(warnings.join('\n')).toContain(
        "'/shared.txt' was changed in another conversation"
      );
      expect(warnings.join('\n')).toContain("'/gone.txt' was deleted in another conversation");
      expect(warnings.join('\n')).toContain("'/new.txt' was created in another conversation");

      let rows = await scratchRows(conversation);
      expect(
        Object.fromEntries(rows.map(row => [row.path, Buffer.from(row.content).toString()]))
      ).toEqual({
        '/shared.txt': 'from two',
        '/gone.txt': 'edited by two',
        '/new.txt': 'from two'
      });
    });

    it('does not overwrite another conversation with a file it never touched', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);
      let { conversation, workspace: seed } = await newWorkspace(fixture, { actor });

      await seed.workspaceFs.writeFile('/a.txt', 'base');
      await seed.commit();

      let one = (await newWorkspace(fixture, { actor, conversation })).workspace;
      let two = (await newWorkspace(fixture, { actor, conversation })).workspace;

      await one.workspaceFs.writeFile('/a.txt', 'updated by one');
      await one.commit();

      expect(await two.commit()).toEqual({ warnings: [] });

      let [row] = await scratchRows(conversation);
      expect(Buffer.from(row!.content).toString()).toBe('updated by one');
    });

    it('skips files that no longer fit and warns instead of failing', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);
      let { conversation, workspace: seed } = await newWorkspace(fixture, { actor });

      let fillers = Math.floor(conversationScratchMaxBytes / areaFileMaxBytes) - 1;
      for (let i = 0; i < fillers; i++) {
        await seed.workspaceFs.writeFile(`/fill${i}.bin`, new Uint8Array(areaFileMaxBytes));
      }
      await seed.commit();

      let one = (await newWorkspace(fixture, { actor, conversation })).workspace;
      let two = (await newWorkspace(fixture, { actor, conversation })).workspace;
      await one.workspaceFs.writeFile('/from-one.bin', new Uint8Array(areaFileMaxBytes));
      expect((await one.commit()).warnings).toEqual([]);

      await two.workspaceFs.writeFile('/from-two.bin', new Uint8Array(areaFileMaxBytes));
      let { warnings } = await two.commit();
      expect(warnings).toEqual([
        "workspace file '/from-two.bin' was not saved because the workspace area is full"
      ]);

      let rows = await scratchRows(conversation);
      expect(rows.map(row => row.path)).toContain('/from-one.bin');
      expect(rows.map(row => row.path)).not.toContain('/from-two.bin');
      expect(rows.reduce((total, row) => total + row.byteSize, 0)).toBeLessThanOrEqual(
        conversationScratchMaxBytes
      );
    });
  });

  describe('project areas', () => {
    let createProject = async (fixture: AssistantFixture) =>
      await productAssistantProjectService.create({
        project: fixture.project,
        instance: fixture.instance,
        actor: fixture.resourceActor,
        auditScope: fixture.auditScope,
        input: { name: uniqueId('project') }
      });

    it('shares project workspace and memory across conversations of the project only', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let assistantProject = await createProject(fixture);
      let otherProject = await createProject(fixture);

      let first = await newWorkspace(fixture, { assistantProject });
      await first.workspace.projectWorkspaceFs!.writeFile('/plan.md', 'plan');
      await first.workspace.projectMemoriesFs!.writeFile('/MEMORY.md', '- ships in May');
      await first.workspace.workspaceFs.writeFile('/scratch.md', 'scratch');
      expect(await first.workspace.commit()).toEqual({ warnings: [] });

      let second = await newWorkspace(fixture, { assistantProject });
      expect(await second.workspace.projectWorkspaceFs!.readFile('/plan.md')).toBe('plan');
      expect(await second.workspace.readProjectMemoryIndex()).toBe('- ships in May');
      expect(await second.workspace.workspaceFs.exists('/scratch.md')).toBe(false);

      let elsewhere = await newWorkspace(fixture, { assistantProject: otherProject });
      expect(await elsewhere.workspace.projectWorkspaceFs!.exists('/plan.md')).toBe(false);
      expect(await elsewhere.workspace.readProjectMemoryIndex()).toBeUndefined();

      let noProject = await newWorkspace(fixture);
      expect(noProject.workspace.projectWorkspaceFs).toBeUndefined();
      expect(noProject.workspace.projectMemoriesFs).toBeUndefined();

      let rows = await db.productAssistantScopedFile.findMany({
        where: { scopeOid: assistantProject.oid },
        orderBy: { path: 'asc' }
      });
      expect(
        rows.map(row => [row.area, row.path, row.assistantProjectOid, row.conversationOid])
      ).toEqual([
        ['project_memories', '/MEMORY.md', assistantProject.oid, null],
        ['project_workspace', '/plan.md', assistantProject.oid, null]
      ]);
    });

    it('shares personal memory across projects and standalone conversations of the same actor only', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let actor = await createOutsider(fixture);
      let stranger = await createOutsider(fixture);
      let projectOne = await createProject(fixture);
      let projectTwo = await createProject(fixture);

      let first = await newWorkspace(fixture, { actor, assistantProject: projectOne });
      await first.workspace.memoriesFs.writeFile('/MEMORY.md', '- prefers tables');
      await first.workspace.projectMemoriesFs!.writeFile('/MEMORY.md', '- project one only');
      await first.workspace.commit();

      let inProjectTwo = await newWorkspace(fixture, { actor, assistantProject: projectTwo });
      expect(await inProjectTwo.workspace.readMemoryIndex()).toBe('- prefers tables');
      expect(await inProjectTwo.workspace.readProjectMemoryIndex()).toBeUndefined();

      let standalone = await newWorkspace(fixture, { actor });
      expect(await standalone.workspace.readMemoryIndex()).toBe('- prefers tables');

      await inProjectTwo.workspace.memoriesFs.writeFile('/team.md', '- works with Sam');
      await inProjectTwo.workspace.commit();

      let again = await newWorkspace(fixture, { actor, assistantProject: projectOne });
      expect(await again.workspace.memoriesFs.readFile('/team.md')).toBe('- works with Sam');

      let strangerInProject = await newWorkspace(fixture, {
        actor: stranger,
        assistantProject: projectOne
      });
      expect(await strangerInProject.workspace.readMemoryIndex()).toBeUndefined();
      expect(await strangerInProject.workspace.memoriesFs.exists('/team.md')).toBe(false);

      expect((await memoryRows(actor)).map(row => row.path)).toEqual([
        '/MEMORY.md',
        '/team.md'
      ]);
      expect(await memoryRows(stranger)).toEqual([]);
    });

    it('commits personal memory, scratch and project areas together and reports project conflicts', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let assistantProject = await createProject(fixture);

      let seed = await newWorkspace(fixture, { assistantProject });
      await seed.workspace.projectMemoriesFs!.writeFile('/decision.md', 'base');
      await seed.workspace.commit();

      let one = await newWorkspace(fixture, { assistantProject });
      let two = await newWorkspace(fixture, { assistantProject });

      await one.workspace.projectMemoriesFs!.writeFile('/decision.md', 'from one');
      await one.workspace.commit();

      await two.workspace.projectMemoriesFs!.writeFile('/decision.md', 'from two');
      await two.workspace.workspaceFs.writeFile('/note.md', 'note');
      await two.workspace.memoriesFs.writeFile('/pref.md', 'pref');
      let { warnings } = await two.workspace.commit();

      expect(warnings).toEqual([
        "project memories file '/decision.md' was changed in another conversation, your version replaced it"
      ]);
      let [decision] = await db.productAssistantScopedFile.findMany({
        where: {
          area: 'project_memories',
          scopeOid: assistantProject.oid,
          path: '/decision.md'
        }
      });
      expect(Buffer.from(decision!.content).toString()).toBe('from two');
      expect((await scratchRows(two.conversation)).map(row => row.path)).toEqual(['/note.md']);
    });
  });

  describe('retention', () => {
    it('deletes personal memories and preferences of a deleted member but keeps other actors', async () => {
      let fixture = await loadAssistantFixture(retentionOrg.ids);
      let { assistant, actor } = await setup(fixture);
      let survivor = await createOutsider(fixture);
      let conversations = new Map<bigint, ProductAssistantConversation>();

      for (let who of [actor, survivor]) {
        let { conversation, workspace } = await newWorkspace(fixture, { actor: who });
        conversations.set(who.oid, conversation);
        await workspace.memoriesFs.writeFile('/MEMORY.md', 'data');
        await workspace.workspaceFs.writeFile('/scratch.md', 'scratch');
        await workspace.commit();
        await productAssistantActorPreferenceService.update({
          assistant,
          actor: who,
          writeApproval: 'allow_all',
          auditScope: fixture.auditScope
        });
      }

      await Fabric.fire('organization.member.deleted:after', {
        organization: fixture.organization,
        member: { actor: fixture.actor } as any,
        auditScope: fixture.auditScope
      });

      let counts = async (resourceActor: ResourceActor) => ({
        memories: (await memoryRows(resourceActor)).length,
        scratch: (await scratchRows(conversations.get(resourceActor.oid)!)).length,
        preferences: await db.productAssistantActorPreference.count({
          where: { resourceActorOid: resourceActor.oid }
        })
      });
      expect(await counts(actor)).toEqual({ memories: 0, scratch: 1, preferences: 0 });
      expect(await counts(survivor)).toEqual({ memories: 1, scratch: 1, preferences: 1 });
    });
  });
});
