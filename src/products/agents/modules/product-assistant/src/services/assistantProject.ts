import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { Instance, ProductAssistantProject, Project, ResourceActor } from '@metorial/db';
import { addAfterTransactionHook, db, ID, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import {
  projectDescriptionMaxLength,
  projectInstructionsMaxLength,
  projectNameMaxLength,
  projectsPerActorMax
} from '../lib/projectLimits';
import { requestAssistantRunCancel } from '../lib/run/cancel';
import { deleteProjectQueue } from '../queues/deleteProject';
import { productAssistantProjectAccessService } from './participant';

export type ProductAssistantProjectCounts = {
  conversations: number;
  files: number;
  skills: number;
  workspaceFiles: number;
  memoryFiles: number;
};

export type ProductAssistantProjectRecord = ProductAssistantProject & {
  counts: ProductAssistantProjectCounts;
};

type Scope = {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
};

let emptyCounts = (): ProductAssistantProjectCounts => ({
  conversations: 0,
  files: 0,
  skills: 0,
  workspaceFiles: 0,
  memoryFiles: 0
});

let toEventPayload = (
  d: Pick<ProductAssistantProject, 'id' | 'name' | 'description' | 'instructions'>
) => ({
  id: d.id,
  name: d.name,
  description: d.description,
  instructionsLength: d.instructions?.length ?? 0
});

let normalizeName = (name: string) => {
  let trimmed = name.trim();
  if (!trimmed.length || trimmed.length > projectNameMaxLength) {
    throw new ServiceError(
      badRequestError({
        message: `The project name must be between 1 and ${projectNameMaxLength} characters.`
      })
    );
  }

  return trimmed;
};

let normalizeDescription = (description: string | null) => {
  let trimmed = description?.trim();
  if (!trimmed) return null;

  if (trimmed.length > projectDescriptionMaxLength) {
    throw new ServiceError(
      badRequestError({
        message: `The project description can have at most ${projectDescriptionMaxLength} characters.`
      })
    );
  }

  return trimmed;
};

let normalizeInstructions = (instructions: string | null) => {
  if (!instructions?.trim()) return null;

  if (instructions.length > projectInstructionsMaxLength) {
    throw new ServiceError(
      badRequestError({
        message: `The project instructions can have at most ${projectInstructionsMaxLength} characters.`
      })
    );
  }

  return instructions;
};

class ProductAssistantProjectServiceImpl {
  private async withCounts(d: {
    rows: ProductAssistantProject[];
  }): Promise<ProductAssistantProjectRecord[]> {
    let counts = await this.getCountsMany({ assistantProjects: d.rows });

    return d.rows.map(row => ({ ...row, counts: counts.get(row.oid) ?? emptyCounts() }));
  }

  private async findOrThrow(
    d: Scope & { assistantProjectId: string; includeDeleting?: boolean }
  ) {
    let assistantProject = await db.productAssistantProject.findFirst({
      where: productAssistantProjectAccessService.projectWhere(d)
    });
    if (!assistantProject) {
      throw new ServiceError(notFoundError('assistant_project', d.assistantProjectId));
    }

    return assistantProject;
  }

  async getCountsMany(d: {
    assistantProjects: Pick<ProductAssistantProject, 'oid'>[];
  }): Promise<Map<bigint, ProductAssistantProjectCounts>> {
    let oids = d.assistantProjects.map(assistantProject => assistantProject.oid);
    let counts = new Map<bigint, ProductAssistantProjectCounts>(
      oids.map(oid => [oid, emptyCounts()])
    );
    if (!oids.length) return counts;

    let [conversations, files, skills, scopedFiles] = await Promise.all([
      db.productAssistantConversation.groupBy({
        by: ['assistantProjectOid'],
        where: { assistantProjectOid: { in: oids } },
        _count: { _all: true }
      }),
      db.productAssistantProjectFile.groupBy({
        by: ['assistantProjectOid'],
        where: { assistantProjectOid: { in: oids } },
        _count: { _all: true }
      }),
      db.productAssistantProjectSkill.groupBy({
        by: ['assistantProjectOid'],
        where: { assistantProjectOid: { in: oids } },
        _count: { _all: true }
      }),
      db.productAssistantScopedFile.groupBy({
        by: ['assistantProjectOid', 'area'],
        where: {
          assistantProjectOid: { in: oids },
          area: { in: ['project_workspace', 'project_memories'] }
        },
        _count: { _all: true }
      })
    ]);

    for (let row of conversations) {
      counts.get(row.assistantProjectOid!)!.conversations = row._count._all;
    }
    for (let row of files) counts.get(row.assistantProjectOid)!.files = row._count._all;
    for (let row of skills) counts.get(row.assistantProjectOid)!.skills = row._count._all;
    for (let row of scopedFiles) {
      let target = counts.get(row.assistantProjectOid!)!;

      if (row.area == 'project_workspace') target.workspaceFiles = row._count._all;
      else target.memoryFiles = row._count._all;
    }

    return counts;
  }

  async getCounts(d: { assistantProject: Pick<ProductAssistantProject, 'oid'> }) {
    let counts = await this.getCountsMany({ assistantProjects: [d.assistantProject] });

    return counts.get(d.assistantProject.oid)!;
  }

  async create(
    d: Scope & {
      auditScope: AuditScope;
      input: { name: string; description?: string | null; instructions?: string | null };
    }
  ): Promise<ProductAssistantProjectRecord> {
    productAssistantProjectAccessService.projectWhere(d);

    let name = normalizeName(d.input.name);
    let description = normalizeDescription(d.input.description ?? null);
    let instructions = normalizeInstructions(d.input.instructions ?? null);
    let id = await ID.generateId('productAssistantProject');

    let event = {
      assistantProject: toEventPayload({ id, name, description, instructions }),
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.project.created:before', event);

    return await withTransaction(async tx => {
      let existing = await tx.productAssistantProject.count({
        where: productAssistantProjectAccessService.projectWhere(d)
      });
      if (existing >= projectsPerActorMax) {
        throw new ServiceError(
          badRequestError({
            message: `You can have at most ${projectsPerActorMax} projects.`
          })
        );
      }

      let assistantProject = await tx.productAssistantProject.create({
        data: {
          id,
          name,
          description,
          instructions,
          projectOid: d.project.oid,
          instanceOid: d.instance.oid,
          createdByResourceActorOid: d.actor.oid
        }
      });

      await Fabric.fire('assistant.project.created:after', event);

      return { ...assistantProject, counts: emptyCounts() };
    });
  }

  async get(
    d: Scope & { assistantProjectId: string }
  ): Promise<ProductAssistantProjectRecord> {
    let assistantProject = await this.findOrThrow(d);

    return (await this.withCounts({ rows: [assistantProject] }))[0]!;
  }

  async list(d: Scope) {
    productAssistantProjectAccessService.projectWhere(d);

    return Paginator.create(({ prisma }) =>
      prisma(async opts =>
        this.withCounts({
          rows: await db.productAssistantProject.findMany({
            ...opts,
            where: productAssistantProjectAccessService.projectWhere(d)
          })
        })
      )
    );
  }

  async update(
    d: Scope & {
      auditScope: AuditScope;
      assistantProjectId: string;
      input: { name?: string; description?: string | null; instructions?: string | null };
    }
  ): Promise<ProductAssistantProjectRecord> {
    let previous = await this.findOrThrow(d);

    let data = {
      name: d.input.name === undefined ? undefined : normalizeName(d.input.name),
      description:
        d.input.description === undefined
          ? undefined
          : normalizeDescription(d.input.description),
      instructions:
        d.input.instructions === undefined
          ? undefined
          : normalizeInstructions(d.input.instructions)
    };

    let event = {
      assistantProject: toEventPayload({
        id: previous.id,
        name: data.name ?? previous.name,
        description: data.description === undefined ? previous.description : data.description,
        instructions:
          data.instructions === undefined ? previous.instructions : data.instructions
      }),
      previousAssistantProject: toEventPayload(previous),
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.project.updated:before', event);

    let assistantProject = await withTransaction(async tx => {
      let current = await tx.productAssistantProject.findFirst({
        where: productAssistantProjectAccessService.projectWhere(d)
      });
      if (!current) {
        throw new ServiceError(notFoundError('assistant_project', d.assistantProjectId));
      }

      let updated = await tx.productAssistantProject.update({
        where: { oid: previous.oid },
        data
      });

      await Fabric.fire('assistant.project.updated:after', event);

      return updated;
    });

    return (await this.withCounts({ rows: [assistantProject] }))[0]!;
  }

  async delete(
    d: Scope & { auditScope: AuditScope; assistantProjectId: string }
  ): Promise<ProductAssistantProjectRecord> {
    let previous = await this.findOrThrow({ ...d, includeDeleting: true });
    let counts = await this.getCounts({ assistantProject: previous });

    if (previous.status == 'deleting') {
      await deleteProjectQueue.add({ assistantProjectId: previous.id });

      return { ...previous, counts };
    }

    let event = {
      assistantProject: toEventPayload(previous),
      counts,
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.project.deleted:before', event);

    let assistantProject = await withTransaction(async tx => {
      let updated = await tx.productAssistantProject.update({
        where: { oid: previous.oid },
        data: { status: 'deleting' }
      });

      await Fabric.fire('assistant.project.deleted:after', event);

      addAfterTransactionHook(async () => {
        await deleteProjectQueue.add({ assistantProjectId: updated.id });
      });

      return updated;
    });

    let running = await db.productAssistantRequest.findMany({
      where: {
        status: 'pending',
        conversation: { assistantProjectOid: assistantProject.oid }
      },
      select: { id: true }
    });
    await Promise.all(
      running.map(request => requestAssistantRunCancel({ requestId: request.id }))
    );

    return { ...assistantProject, counts };
  }
}

export let productAssistantProjectService = Service.create(
  'productAssistantProjectService',
  () => new ProductAssistantProjectServiceImpl()
).build();
