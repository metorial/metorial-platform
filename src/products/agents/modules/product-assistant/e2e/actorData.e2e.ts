import { expectServiceError, firstPage, uniqueId, useOrganization } from '@metorial/e2e';
import { db } from '@metorial/e2e/db';
import { Fabric } from '@metorial/fabric';
import { describe, expect, it } from 'vitest';
import {
  productAssistantActorFileService,
  productAssistantActorPreferenceService,
  productAssistantConversationService
} from '../src';
import {
  actorAreaMaxBytes,
  actorFileMaxBytes,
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

  let seedFile = async (
    fixture: AssistantFixture,
    area: 'workspace' | 'memories',
    path: string,
    content: string
  ) => {
    let { assistant, actor } = await setup(fixture);
    let workspace = await createActorWorkspace({ assistant, actor });
    await (area == 'workspace' ? workspace.workspaceFs : workspace.memoriesFs).writeFile(
      path,
      content
    );
    await workspace.commit();

    return await db.productAssistantActorFile.findFirstOrThrow({
      where: { assistantOid: assistant.oid, resourceActorOid: actor.oid, area, path }
    });
  };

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

  describe('files', () => {
    it('lists files without content, filters by area and returns content on get', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let { assistant, actor } = await setup(fixture);
      let name = `${uniqueId('note')}.md`;

      let memory = await seedFile(fixture, 'memories', `/${name}`, 'remember this');
      let work = await seedFile(fixture, 'workspace', `/${name}`, 'draft');

      let all = await firstPage(
        await productAssistantActorFileService.list({ assistant, actor })
      );
      expect(all.map(file => file.id)).toEqual(expect.arrayContaining([memory.id, work.id]));
      for (let file of all) expect('content' in file).toBe(false);

      let memories = await firstPage(
        await productAssistantActorFileService.list({ assistant, actor, area: 'memories' })
      );
      expect(memories.every(file => file.area == 'memories')).toBe(true);
      expect(memories.map(file => file.id)).toContain(memory.id);
      expect(memories.map(file => file.id)).not.toContain(work.id);

      let fetched = await productAssistantActorFileService.get({
        assistant,
        actor,
        fileId: memory.id
      });
      expect(fetched).toMatchObject({ id: memory.id, path: `/${name}`, byteSize: 13 });
      expect(Buffer.from(fetched.content).toString()).toBe('remember this');
    });

    it('deletes a file, fires audit events without content and leaves the others', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let { assistant, actor } = await setup(fixture);
      let doomed = await seedFile(fixture, 'workspace', `/${uniqueId('doomed')}.md`, 'secret');
      let kept = await seedFile(fixture, 'workspace', `/${uniqueId('kept')}.md`, 'keep');

      let events: any[] = [];
      let stop = Fabric.listen('assistant.file.deleted:after', event => {
        events.push(event);
      });

      try {
        await productAssistantActorFileService.delete({
          assistant,
          actor,
          fileId: doomed.id,
          auditScope: fixture.auditScope
        });
      } finally {
        stop();
      }

      expect(events).toHaveLength(1);
      expect(events[0].file).toMatchObject({ id: doomed.id, path: doomed.path, byteSize: 6 });
      expect('content' in events[0].file).toBe(false);
      expect(
        await db.productAssistantActorFile.findUnique({ where: { id: doomed.id } })
      ).toBeNull();
      expect(
        await db.productAssistantActorFile.findUnique({ where: { id: kept.id } })
      ).not.toBeNull();

      await expectServiceError(
        productAssistantActorFileService.get({ assistant, actor, fileId: doomed.id }),
        'not_found'
      );
    });

    it('does not expose or delete files of other actors or organizations', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let { assistant, actor } = await setup(fixture);
      let file = await seedFile(fixture, 'memories', `/${uniqueId('private')}.md`, 'mine');
      let outsider = await createOutsider(fixture);

      await expectServiceError(
        productAssistantActorFileService.get({ assistant, actor: outsider, fileId: file.id }),
        'not_found'
      );
      await expectServiceError(
        productAssistantActorFileService.delete({
          assistant,
          actor: outsider,
          fileId: file.id,
          auditScope: fixture.auditScope
        }),
        'not_found'
      );
      expect(
        await firstPage(
          await productAssistantActorFileService.list({ assistant, actor: outsider })
        )
      ).toEqual([]);

      let otherFixture = await loadAssistantFixture(otherOrg.ids);
      let otherAssistant = await getTestAssistant(otherFixture);
      await expectServiceError(
        productAssistantActorFileService.get({
          assistant: otherAssistant,
          actor: otherFixture.resourceActor,
          fileId: file.id
        }),
        'not_found'
      );
      expect(
        await db.productAssistantActorFile.findUnique({ where: { id: file.id } })
      ).not.toBeNull();
    });
  });

  describe('workspace', () => {
    it('persists committed files and hydrates them into a new workspace', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let { assistant, actor } = await setup(fixture);
      let outsider = await createOutsider(fixture);

      let first = await createActorWorkspace({ assistant, actor: outsider });
      await first.workspaceFs.mkdir('/reports', { recursive: true });
      await first.workspaceFs.writeFile('/reports/q1.md', 'numbers');
      await first.memoriesFs.writeFile('/MEMORY.md', '- prefers tables');
      expect(await first.commit()).toEqual({ warnings: [] });

      let second = await createActorWorkspace({ assistant, actor: outsider });
      expect(await second.workspaceFs.readFile('/reports/q1.md')).toBe('numbers');
      expect(await second.readMemoryIndex()).toBe('- prefers tables');

      let stranger = await createActorWorkspace({ assistant, actor });
      expect(await stranger.workspaceFs.exists('/reports/q1.md')).toBe(false);
      expect(await stranger.readMemoryIndex()).toBeUndefined();
    });

    it('bumps the version only for changed files and deletes removed files', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let { assistant } = await setup(fixture);
      let actor = await createOutsider(fixture);
      let owner = { assistantOid: assistant.oid, resourceActorOid: actor.oid };

      let workspace = await createActorWorkspace({ assistant, actor });
      await workspace.workspaceFs.writeFile('/a.txt', 'one');
      await workspace.workspaceFs.writeFile('/b.txt', 'two');
      await workspace.commit();

      await workspace.workspaceFs.writeFile('/a.txt', 'changed');
      await workspace.workspaceFs.rm('/b.txt');
      await workspace.commit();
      await workspace.commit();

      let rows = await db.productAssistantActorFile.findMany({ where: owner });
      expect(rows.map(row => [row.path, row.version, row.byteSize])).toEqual([
        ['/a.txt', 2, 7]
      ]);
      expect(rows[0]!.sha256).toHaveLength(64);
    });

    it('lets the last writer win and reports what it replaced', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let { assistant } = await setup(fixture);
      let actor = await createOutsider(fixture);
      let owner = { assistantOid: assistant.oid, resourceActorOid: actor.oid };

      let seed = await createActorWorkspace({ assistant, actor });
      await seed.workspaceFs.writeFile('/shared.txt', 'base');
      await seed.workspaceFs.writeFile('/gone.txt', 'base');
      await seed.commit();

      let one = await createActorWorkspace({ assistant, actor });
      let two = await createActorWorkspace({ assistant, actor });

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

      let rows = await db.productAssistantActorFile.findMany({
        where: { ...owner, area: 'workspace' }
      });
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
      let { assistant } = await setup(fixture);
      let actor = await createOutsider(fixture);

      let seed = await createActorWorkspace({ assistant, actor });
      await seed.workspaceFs.writeFile('/a.txt', 'base');
      await seed.commit();

      let one = await createActorWorkspace({ assistant, actor });
      let two = await createActorWorkspace({ assistant, actor });

      await one.workspaceFs.writeFile('/a.txt', 'updated by one');
      await one.commit();

      expect(await two.commit()).toEqual({ warnings: [] });

      let row = await db.productAssistantActorFile.findFirstOrThrow({
        where: { assistantOid: assistant.oid, resourceActorOid: actor.oid, path: '/a.txt' }
      });
      expect(Buffer.from(row.content).toString()).toBe('updated by one');
    });

    it('skips files that no longer fit and warns instead of failing', async () => {
      let fixture = await loadAssistantFixture(org.ids);
      let { assistant } = await setup(fixture);
      let actor = await createOutsider(fixture);

      let fillers = Math.floor(actorAreaMaxBytes / actorFileMaxBytes) - 1;
      let seed = await createActorWorkspace({ assistant, actor });
      for (let i = 0; i < fillers; i++) {
        await seed.workspaceFs.writeFile(`/fill${i}.bin`, new Uint8Array(actorFileMaxBytes));
      }
      await seed.commit();

      let one = await createActorWorkspace({ assistant, actor });
      let two = await createActorWorkspace({ assistant, actor });
      await one.workspaceFs.writeFile('/from-one.bin', new Uint8Array(actorFileMaxBytes));
      expect((await one.commit()).warnings).toEqual([]);

      await two.workspaceFs.writeFile('/from-two.bin', new Uint8Array(actorFileMaxBytes));
      let { warnings } = await two.commit();
      expect(warnings).toEqual([
        "workspace file '/from-two.bin' was not saved because the workspace area is full"
      ]);

      let rows = await db.productAssistantActorFile.findMany({
        where: { assistantOid: assistant.oid, resourceActorOid: actor.oid, area: 'workspace' }
      });
      expect(rows.map(row => row.path)).toContain('/from-one.bin');
      expect(rows.map(row => row.path)).not.toContain('/from-two.bin');
      expect(rows.reduce((total, row) => total + row.byteSize, 0)).toBeLessThanOrEqual(
        actorAreaMaxBytes
      );
    });
  });

  describe('retention', () => {
    it('deletes files and preferences of a deleted member but keeps other actors', async () => {
      let fixture = await loadAssistantFixture(retentionOrg.ids);
      let { assistant, actor } = await setup(fixture);
      let survivor = await createOutsider(fixture);

      for (let who of [actor, survivor]) {
        let workspace = await createActorWorkspace({ assistant, actor: who });
        await workspace.memoriesFs.writeFile('/MEMORY.md', 'data');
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

      let counts = async (resourceActorOid: bigint) => ({
        files: await db.productAssistantActorFile.count({ where: { resourceActorOid } }),
        preferences: await db.productAssistantActorPreference.count({
          where: { resourceActorOid }
        })
      });
      expect(await counts(actor.oid)).toEqual({ files: 0, preferences: 0 });
      expect(await counts(survivor.oid)).toEqual({ files: 1, preferences: 1 });
    });
  });
});
