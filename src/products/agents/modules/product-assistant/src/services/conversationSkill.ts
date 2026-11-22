import {
  badRequestError,
  conflictError,
  forbiddenError,
  notFoundError,
  ServiceError
} from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type {
  Instance,
  Prisma,
  ProductAssistantConversation,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, ID, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import type { AssistantAccess } from '../lib/definitions/implementation';
import { loadReadableSkill } from '../lib/skillAccess';
import { maxConversationSkills } from '../lib/userSkills/limits';
import type { ResolvedSkill, UnavailableSkill } from '../lib/userSkills/types';
import { productAssistantConversationParticipantService } from './participant';

let conversationSkillInclude = {
  skill: true
} satisfies Prisma.ProductAssistantConversationSkillInclude;

type ConversationSkillRow = Prisma.ProductAssistantConversationSkillGetPayload<{
  include: typeof conversationSkillInclude;
}>;

export type ProductAssistantConversationSkillRecord = ConversationSkillRow & {
  available: boolean;
};

type Scope = {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  conversation: ProductAssistantConversation;
};

type Availability =
  | { available: true; resolved: ResolvedSkill }
  | { available: false; reason: UnavailableSkill['reason'] };

class ProductAssistantConversationSkillServiceImpl {
  private assertAccess(d: Scope) {
    productAssistantConversationParticipantService.assertConversationAccess(d);
  }

  private async getAvailability(d: {
    project: Project;
    instance: Instance;
    access?: AssistantAccess;
    row: ConversationSkillRow;
  }): Promise<Availability> {
    if (d.row.skill.status != 'active') return { available: false, reason: 'deleted' };
    if (!d.access) {
      return { available: false, reason: 'no_access' };
    }

    try {
      let { skill, store } = await loadReadableSkill({
        project: d.project,
        instance: d.instance,
        access: d.access,
        skillId: d.row.skill.id
      });

      return {
        available: true,
        resolved: {
          id: skill.id,
          name: skill.name,
          slug: skill.slug,
          description: skill.description,
          storeId: store.id
        }
      };
    } catch (error) {
      if (error instanceof ServiceError) return { available: false, reason: 'no_access' };
      throw error;
    }
  }

  private async withAvailability(d: {
    project: Project;
    instance: Instance;
    access?: AssistantAccess;
    rows: ConversationSkillRow[];
  }): Promise<ProductAssistantConversationSkillRecord[]> {
    return await Promise.all(
      d.rows.map(async row => ({
        ...row,
        available: (await this.getAvailability({ ...d, row })).available
      }))
    );
  }

  async attach(
    d: Scope & {
      access: AssistantAccess;
      auditScope: AuditScope;
      skillId: string;
    }
  ): Promise<ProductAssistantConversationSkillRecord> {
    this.assertAccess(d);

    let { skill } = await loadReadableSkill({
      project: d.project,
      instance: d.instance,
      access: d.access,
      skillId: d.skillId
    });

    let event = {
      conversation: d.conversation,
      skill: { id: skill.id, name: skill.name },
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.conversation.skill.attached:before', event);

    let row = await withTransaction(async tx => {
      let existing = await tx.productAssistantConversationSkill.findMany({
        where: { conversationOid: d.conversation.oid },
        select: { skillOid: true }
      });

      if (existing.some(item => item.skillOid == skill.oid)) {
        throw new ServiceError(
          conflictError({ message: 'This skill is already attached to the conversation.' })
        );
      }
      if (existing.length >= maxConversationSkills) {
        throw new ServiceError(
          badRequestError({
            message: `A conversation can have at most ${maxConversationSkills} skills attached.`
          })
        );
      }

      let created = await tx.productAssistantConversationSkill.create({
        data: {
          id: await ID.generateId('productAssistantConversationSkill'),
          conversationOid: d.conversation.oid,
          skillOid: skill.oid,
          attachedByResourceActorOid: d.actor.oid
        },
        include: conversationSkillInclude
      });

      await Fabric.fire('assistant.conversation.skill.attached:after', event);

      return created;
    });

    return { ...row, available: true };
  }

  async detach(
    d: Scope & {
      access?: AssistantAccess;
      auditScope: AuditScope;
      skillId: string;
    }
  ): Promise<ProductAssistantConversationSkillRecord> {
    this.assertAccess(d);

    let row = await db.productAssistantConversationSkill.findFirst({
      where: { conversationOid: d.conversation.oid, skill: { id: d.skillId } },
      include: conversationSkillInclude
    });
    if (!row) throw new ServiceError(notFoundError('assistant_conversation_skill', d.skillId));

    let event = {
      conversation: d.conversation,
      skill: { id: row.skill.id, name: row.skill.name },
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.conversation.skill.detached:before', event);

    await withTransaction(async tx => {
      await tx.productAssistantConversationSkill.deleteMany({ where: { oid: row.oid } });

      await Fabric.fire('assistant.conversation.skill.detached:after', event);
    });

    return (await this.withAvailability({ ...d, rows: [row] }))[0]!;
  }

  async list(d: Scope & { access: AssistantAccess }) {
    this.assertAccess(d);

    return Paginator.create(({ prisma }) =>
      prisma(async opts =>
        this.withAvailability({
          ...d,
          rows: await db.productAssistantConversationSkill.findMany({
            ...opts,
            where: { conversationOid: d.conversation.oid },
            include: conversationSkillInclude
          })
        })
      )
    );
  }

  async prepareForCreate(d: {
    project: Project;
    instance: Instance;
    access?: AssistantAccess;
    skillIds: string[];
  }) {
    let skillIds = [...new Set(d.skillIds)];
    if (!skillIds.length) return [];

    if (skillIds.length > maxConversationSkills) {
      throw new ServiceError(
        badRequestError({
          message: `A conversation can have at most ${maxConversationSkills} skills attached.`
        })
      );
    }
    if (!d.access) {
      throw new ServiceError(forbiddenError({ message: 'You cannot read these skills.' }));
    }

    let access = d.access;

    return await Promise.all(
      skillIds.map(async skillId => {
        let { skill } = await loadReadableSkill({
          project: d.project,
          instance: d.instance,
          access,
          skillId
        });

        return skill;
      })
    );
  }

  async attachPreparedOnCreate(d: {
    conversation: ProductAssistantConversation;
    actor: ResourceActor;
    auditScope: AuditScope;
    skills: { oid: bigint; id: string; name: string }[];
  }) {
    await withTransaction(async tx => {
      for (let skill of d.skills) {
        let event = {
          conversation: d.conversation,
          skill: { id: skill.id, name: skill.name },
          actor: d.actor,
          auditScope: d.auditScope
        };

        await Fabric.fire('assistant.conversation.skill.attached:before', event);

        await tx.productAssistantConversationSkill.create({
          data: {
            id: await ID.generateId('productAssistantConversationSkill'),
            conversationOid: d.conversation.oid,
            skillOid: skill.oid,
            attachedByResourceActorOid: d.actor.oid
          }
        });

        await Fabric.fire('assistant.conversation.skill.attached:after', event);
      }
    });
  }

  async resolveForRequest(d: {
    project: Project;
    instance: Instance;
    conversation: Pick<ProductAssistantConversation, 'oid'>;
    access: AssistantAccess;
  }): Promise<{ available: ResolvedSkill[]; unavailable: UnavailableSkill[] }> {
    let rows = await db.productAssistantConversationSkill.findMany({
      where: { conversationOid: d.conversation.oid },
      include: conversationSkillInclude,
      orderBy: { oid: 'asc' }
    });

    let available: ResolvedSkill[] = [];
    let unavailable: UnavailableSkill[] = [];

    let results = await Promise.all(
      rows.map(async row => ({ row, result: await this.getAvailability({ ...d, row }) }))
    );

    for (let { row, result } of results) {
      if (result.available) {
        available.push(result.resolved);
        continue;
      }

      unavailable.push({
        skillId: row.skill.id,
        name: result.reason == 'deleted' ? row.skill.name : undefined,
        reason: result.reason
      });
    }

    return { available, unavailable };
  }
}

export let productAssistantConversationSkillService = Service.create(
  'productAssistantConversationSkillService',
  () => new ProductAssistantConversationSkillServiceImpl()
).build();
