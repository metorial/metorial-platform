import { expectServiceError, firstPage, uniqueId, useOrganization } from '@metorial/e2e';
import { db } from '@metorial/e2e/db';
import { ID } from '@metorial/db';
import {
  accessTagService,
  consumerSkillReadRoles,
  createResourceAuthorization,
  storeAccessGrantService,
  type RestrictedResourceActor
} from '@metorial/module-access';
import { skillService } from '@metorial/module-skill';
import { describe, expect, it } from 'vitest';
import {
  maxConversationSkills,
  productAssistantConversationService,
  productAssistantConversationSkillService,
  type AssistantAccess
} from '../src';
import {
  createConversation,
  createOutsider,
  loadAssistantFixture,
  type AssistantFixture
} from './_fixtures';

let privileged = createResourceAuthorization({ restricted: false });

let memberAccess = (): AssistantAccess => ({ authorization: privileged });

let createSkill = async (
  fixture: AssistantFixture,
  input: { name?: string; description?: string | null } = {}
) =>
  await skillService.createSkill({
    project: fixture.project,
    instance: fixture.instance,
    auditScope: fixture.auditScope,
    input: {
      id: await ID.generateId('skill'),
      authorization: privileged,
      name: input.name ?? uniqueId('skill'),
      description:
        input.description === undefined ? 'Created by the e2e suite' : input.description
    }
  });

let archiveSkill = async (
  fixture: AssistantFixture,
  skill: Awaited<ReturnType<typeof createSkill>>
) =>
  await skillService.archiveSkill({
    project: fixture.project,
    instance: fixture.instance,
    auditScope: fixture.auditScope,
    skill,
    authorization: privileged
  });

let createRestrictedViewer = async (fixture: AssistantFixture) => {
  let actor = await createOutsider(fixture);
  let accessTag = await accessTagService.createAccessTag({ instance: fixture.instance });
  let accessTags = [{ accessTagOid: accessTag.oid }];

  let access: AssistantAccess = {
    authorization: {
      type: 'restricted',
      resourceActor: actor as RestrictedResourceActor,
      accessTags
    },
    accessTags
  };

  return { actor, accessTag, access };
};

let grantRead = async (
  fixture: AssistantFixture,
  accessTag: { oid: bigint },
  skill: { oid: bigint }
) => {
  let policy = await db.accessTagPolicy.create({
    data: {
      id: await ID.generateId('accessTagPolicy'),
      name: uniqueId('e2e-skill-policy'),
      roles: [...consumerSkillReadRoles],
      organizationOid: fixture.organization.oid
    }
  });

  await db.accessTagEntity.create({
    data: { accessTagOid: accessTag.oid, accessTagPolicyOid: policy.oid, skillOid: skill.oid }
  });
  await storeAccessGrantService.syncSkillGrants({ skillOid: skill.oid });

  return policy;
};

let revokeRead = async (
  accessTag: { oid: bigint },
  policy: { oid: bigint },
  skill: { oid: bigint }
) => {
  await db.accessTagEntity.deleteMany({
    where: { accessTagOid: accessTag.oid, accessTagPolicyOid: policy.oid }
  });
  await storeAccessGrantService.syncSkillGrants({ skillOid: skill.oid });
};

describe('module-product-assistant: conversation skills', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();

  let scope = (
    fixture: AssistantFixture,
    conversation: Awaited<ReturnType<typeof createConversation>>
  ) => ({
    project: fixture.project,
    instance: fixture.instance,
    actor: fixture.resourceActor,
    conversation
  });

  let attach = async (
    fixture: AssistantFixture,
    conversation: Awaited<ReturnType<typeof createConversation>>,
    skillId: string,
    access: AssistantAccess = memberAccess()
  ) =>
    await productAssistantConversationSkillService.attach({
      ...scope(fixture, conversation),
      access,
      auditScope: fixture.auditScope,
      skillId
    });

  it('attaches a readable skill, persists the row and lists it as available', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let skill = await createSkill(fixture, { name: uniqueId('writer') });

    let attached = await attach(fixture, conversation, skill.id);
    expect(attached).toMatchObject({
      available: true,
      skill: { id: skill.id, name: skill.name }
    });
    expect(attached.id).toMatch(/^paskill_/);

    let row = await db.productAssistantConversationSkill.findUniqueOrThrow({
      where: { id: attached.id }
    });
    expect(row).toMatchObject({
      conversationOid: conversation.oid,
      skillOid: skill.oid,
      attachedByResourceActorOid: fixture.resourceActor.oid
    });

    let paginator = await productAssistantConversationSkillService.list({
      ...scope(fixture, conversation),
      access: memberAccess()
    });
    let listed = await firstPage(paginator);
    expect(listed.map(item => [item.skill.id, item.available])).toEqual([[skill.id, true]]);
  });

  it('rejects duplicates', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let skill = await createSkill(fixture);

    await attach(fixture, conversation, skill.id);
    await expectServiceError(attach(fixture, conversation, skill.id), 'conflict');

    expect(
      await db.productAssistantConversationSkill.count({
        where: { conversationOid: conversation.oid }
      })
    ).toBe(1);
  });

  it('caps the skills on a conversation', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);

    for (let index = 0; index < maxConversationSkills; index++) {
      await attach(fixture, conversation, (await createSkill(fixture)).id);
    }

    await expectServiceError(
      attach(fixture, conversation, (await createSkill(fixture)).id),
      'bad_request'
    );
    expect(
      await db.productAssistantConversationSkill.count({
        where: { conversationOid: conversation.oid }
      })
    ).toBe(maxConversationSkills);
  });

  it('requires read access to the skill, and hides skills it cannot see', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let viewer = await createRestrictedViewer(fixture);
    let conversation = await createConversation(fixture, { actor: viewer.actor });
    let ungranted = await createSkill(fixture);
    let granted = await createSkill(fixture);
    await grantRead(fixture, viewer.accessTag, granted);

    let viewerScope = { ...scope(fixture, conversation), actor: viewer.actor };
    let viewerAttach = (skillId: string) =>
      productAssistantConversationSkillService.attach({
        ...viewerScope,
        access: viewer.access,
        auditScope: fixture.auditScope,
        skillId
      });

    await expectServiceError(viewerAttach(ungranted.id), 'not_found');
    expect((await viewerAttach(granted.id)).available).toBe(true);
    expect(
      await db.productAssistantConversationSkill.count({
        where: { conversationOid: conversation.oid }
      })
    ).toBe(1);
  });

  it('only lets the conversation owner attach, list and detach', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let outsider = await createOutsider(fixture);
    let conversation = await createConversation(fixture);
    let skill = await createSkill(fixture);
    await attach(fixture, conversation, skill.id);

    let outsiderScope = { ...scope(fixture, conversation), actor: outsider };

    await expectServiceError(
      productAssistantConversationSkillService.attach({
        ...outsiderScope,
        access: memberAccess(),
        auditScope: fixture.auditScope,
        skillId: skill.id
      }),
      'not_found'
    );
    await expectServiceError(
      productAssistantConversationSkillService.list({
        ...outsiderScope,
        access: memberAccess()
      }),
      'not_found'
    );
    await expectServiceError(
      productAssistantConversationSkillService.detach({
        ...outsiderScope,
        auditScope: fixture.auditScope,
        skillId: skill.id
      }),
      'not_found'
    );
  });

  it('rejects skills from another tenant', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let other = await loadAssistantFixture(otherOrg.ids);
    let conversation = await createConversation(fixture);
    let foreign = await createSkill(other);

    await expectServiceError(attach(fixture, conversation, foreign.id), 'not_found');
    await expectServiceError(
      attach(fixture, conversation, 'skill_does_not_exist'),
      'not_found'
    );
  });

  it('detaches a skill and rejects detaching one that is not attached', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let skill = await createSkill(fixture);
    let never = await createSkill(fixture);
    await attach(fixture, conversation, skill.id);

    let detached = await productAssistantConversationSkillService.detach({
      ...scope(fixture, conversation),
      access: memberAccess(),
      auditScope: fixture.auditScope,
      skillId: skill.id
    });
    expect(detached.skill.id).toBe(skill.id);
    expect(
      await db.productAssistantConversationSkill.count({
        where: { conversationOid: conversation.oid }
      })
    ).toBe(0);

    await expectServiceError(
      productAssistantConversationSkillService.detach({
        ...scope(fixture, conversation),
        auditScope: fixture.auditScope,
        skillId: never.id
      }),
      'not_found'
    );

    await attach(fixture, conversation, skill.id);
  });

  it('resolves available skills and reports lost access and deleted skills', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let viewer = await createRestrictedViewer(fixture);
    let conversation = await createConversation(fixture, { actor: viewer.actor });
    let kept = await createSkill(fixture, { name: uniqueId('kept') });
    let revoked = await createSkill(fixture, { name: uniqueId('revoked') });
    let archived = await createSkill(fixture, { name: uniqueId('archived') });
    let policies = new Map<string, { oid: bigint }>();

    for (let skill of [kept, revoked, archived]) {
      policies.set(skill.id, await grantRead(fixture, viewer.accessTag, skill));
      await productAssistantConversationSkillService.attach({
        ...scope(fixture, conversation),
        actor: viewer.actor,
        access: viewer.access,
        auditScope: fixture.auditScope,
        skillId: skill.id
      });
    }

    let resolve = () =>
      productAssistantConversationSkillService.resolveForRequest({
        project: fixture.project,
        instance: fixture.instance,
        conversation,
        access: viewer.access
      });

    let before = await resolve();
    expect(before.unavailable).toEqual([]);
    expect(before.available.map(skill => skill.id).sort()).toEqual(
      [kept.id, revoked.id, archived.id].sort()
    );
    expect(before.available.find(skill => skill.id == kept.id)).toMatchObject({
      name: kept.name,
      storeId: kept.store!.id
    });

    await revokeRead(viewer.accessTag, policies.get(revoked.id)!, revoked);
    await archiveSkill(fixture, archived);

    let after = await resolve();
    expect(after.available.map(skill => skill.id)).toEqual([kept.id]);
    expect(after.unavailable).toHaveLength(2);
    expect(after.unavailable).toContainEqual({
      skillId: revoked.id,
      name: undefined,
      reason: 'no_access'
    });
    expect(after.unavailable).toContainEqual({
      skillId: archived.id,
      name: archived.name,
      reason: 'deleted'
    });

    let paginator = await productAssistantConversationSkillService.list({
      ...scope(fixture, conversation),
      actor: viewer.actor,
      access: viewer.access
    });
    let listed = await firstPage(paginator);
    expect(Object.fromEntries(listed.map(item => [item.skill.id, item.available]))).toEqual({
      [kept.id]: true,
      [revoked.id]: false,
      [archived.id]: false
    });
  });

  it('creates a conversation with skills attached', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let first = await createSkill(fixture);
    let second = await createSkill(fixture);

    let conversation = await productAssistantConversationService.createAssistantConversation({
      project: fixture.project,
      instance: fixture.instance,
      actor: fixture.resourceActor,
      access: memberAccess(),
      auditScope: fixture.auditScope,
      skillIds: [first.id, second.id, first.id],
      input: { assistantId: 'test' }
    });

    let rows = await db.productAssistantConversationSkill.findMany({
      where: { conversationOid: conversation.oid },
      include: { skill: true }
    });
    expect(rows.map(row => row.skill.id).sort()).toEqual([first.id, second.id].sort());
    expect(
      rows.every(row => row.attachedByResourceActorOid == fixture.resourceActor.oid)
    ).toBe(true);
  });

  it('creates nothing when a skill on create cannot be read', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let viewer = await createRestrictedViewer(fixture);
    let ungranted = await createSkill(fixture);
    let title = uniqueId('no-skill-access');

    await expectServiceError(
      productAssistantConversationService.createAssistantConversation({
        project: fixture.project,
        instance: fixture.instance,
        actor: viewer.actor,
        access: viewer.access,
        auditScope: fixture.auditScope,
        skillIds: [ungranted.id],
        input: { assistantId: 'test', title }
      }),
      'not_found'
    );
    expect(await db.productAssistantConversation.count({ where: { title } })).toBe(0);

    await expectServiceError(
      productAssistantConversationService.createAssistantConversation({
        project: fixture.project,
        instance: fixture.instance,
        actor: fixture.resourceActor,
        auditScope: fixture.auditScope,
        skillIds: [ungranted.id],
        input: { assistantId: 'test', title }
      }),
      'forbidden'
    );
    expect(await db.productAssistantConversation.count({ where: { title } })).toBe(0);
  });

  it('caps the skills on create', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let skills = await Promise.all(
      Array.from({ length: maxConversationSkills + 1 }, () => createSkill(fixture))
    );

    await expectServiceError(
      productAssistantConversationService.createAssistantConversation({
        project: fixture.project,
        instance: fixture.instance,
        actor: fixture.resourceActor,
        access: memberAccess(),
        auditScope: fixture.auditScope,
        skillIds: skills.map(skill => skill.id),
        input: { assistantId: 'test' }
      }),
      'bad_request'
    );
  });
});
