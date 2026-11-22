import { badRequestError, conflictError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { Instance, Prisma, Project, ResourceActor } from '@metorial/db';
import { db, ID, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import type { AssistantAccess } from '../lib/definitions/implementation';
import { projectSkillsMax } from '../lib/projectLimits';
import { loadReadableSkill } from '../lib/skillAccess';
import { productAssistantProjectAccessService } from './participant';

let projectSkillInclude = {
  skill: true
} satisfies Prisma.ProductAssistantProjectSkillInclude;

type ProjectSkillRow = Prisma.ProductAssistantProjectSkillGetPayload<{
  include: typeof projectSkillInclude;
}>;

export type ProductAssistantProjectSkillRecord = ProjectSkillRow & {
  available: boolean;
};

type Scope = {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  assistantProjectId: string;
};

class ProductAssistantProjectSkillServiceImpl {
  private async getProject(d: Scope) {
    let assistantProject = await db.productAssistantProject.findFirst({
      where: productAssistantProjectAccessService.projectWhere(d)
    });
    if (!assistantProject) {
      throw new ServiceError(notFoundError('assistant_project', d.assistantProjectId));
    }

    return assistantProject;
  }

  private async isAvailable(d: {
    project: Project;
    instance: Instance;
    access?: AssistantAccess;
    row: ProjectSkillRow;
  }) {
    if (d.row.skill.status != 'active' || !d.access) return false;

    try {
      await loadReadableSkill({
        project: d.project,
        instance: d.instance,
        access: d.access,
        skillId: d.row.skill.id
      });

      return true;
    } catch (error) {
      if (error instanceof ServiceError) return false;
      throw error;
    }
  }

  private async withAvailability(d: {
    project: Project;
    instance: Instance;
    access?: AssistantAccess;
    rows: ProjectSkillRow[];
  }): Promise<ProductAssistantProjectSkillRecord[]> {
    return await Promise.all(
      d.rows.map(async row => ({ ...row, available: await this.isAvailable({ ...d, row }) }))
    );
  }

  async attach(
    d: Scope & {
      access: AssistantAccess;
      auditScope: AuditScope;
      skillId: string;
    }
  ): Promise<ProductAssistantProjectSkillRecord> {
    let assistantProject = await this.getProject(d);

    let { skill } = await loadReadableSkill({
      project: d.project,
      instance: d.instance,
      access: d.access,
      skillId: d.skillId
    });

    let event = {
      assistantProject: { id: assistantProject.id },
      skill: { id: skill.id, name: skill.name },
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.project.skill.attached:before', event);

    let row = await withTransaction(async tx => {
      let current = await tx.productAssistantProject.findFirst({
        where: productAssistantProjectAccessService.projectWhere(d)
      });
      if (!current) {
        throw new ServiceError(notFoundError('assistant_project', d.assistantProjectId));
      }

      let existing = await tx.productAssistantProjectSkill.findMany({
        where: { assistantProjectOid: assistantProject.oid },
        select: { skillOid: true }
      });

      if (existing.some(item => item.skillOid == skill.oid)) {
        throw new ServiceError(
          conflictError({ message: 'This skill is already attached to the project.' })
        );
      }
      if (existing.length >= projectSkillsMax) {
        throw new ServiceError(
          badRequestError({
            message: `A project can have at most ${projectSkillsMax} skills attached.`
          })
        );
      }

      let created = await tx.productAssistantProjectSkill.create({
        data: {
          id: await ID.generateId('productAssistantProjectSkill'),
          assistantProjectOid: assistantProject.oid,
          skillOid: skill.oid,
          attachedByResourceActorOid: d.actor.oid
        },
        include: projectSkillInclude
      });

      await Fabric.fire('assistant.project.skill.attached:after', event);

      return created;
    });

    return { ...row, available: true };
  }

  async detach(
    d: Scope & {
      access?: AssistantAccess;
      auditScope: AuditScope;
      projectSkillId: string;
    }
  ): Promise<ProductAssistantProjectSkillRecord> {
    let assistantProject = await this.getProject(d);

    let row = await db.productAssistantProjectSkill.findFirst({
      where: { id: d.projectSkillId, assistantProjectOid: assistantProject.oid },
      include: projectSkillInclude
    });
    if (!row)
      throw new ServiceError(notFoundError('assistant_project_skill', d.projectSkillId));

    let event = {
      assistantProject: { id: assistantProject.id },
      skill: { id: row.skill.id, name: row.skill.name },
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.project.skill.detached:before', event);

    await withTransaction(async tx => {
      await tx.productAssistantProjectSkill.deleteMany({ where: { oid: row.oid } });

      await Fabric.fire('assistant.project.skill.detached:after', event);
    });

    return (await this.withAvailability({ ...d, rows: [row] }))[0]!;
  }

  async list(d: Scope & { access: AssistantAccess }) {
    let assistantProject = await this.getProject(d);

    return Paginator.create(({ prisma }) =>
      prisma(async opts =>
        this.withAvailability({
          ...d,
          rows: await db.productAssistantProjectSkill.findMany({
            ...opts,
            where: { assistantProjectOid: assistantProject.oid },
            include: projectSkillInclude
          })
        })
      )
    );
  }
}

export let productAssistantProjectSkillService = Service.create(
  'productAssistantProjectSkillService',
  () => new ProductAssistantProjectSkillServiceImpl()
).build();
