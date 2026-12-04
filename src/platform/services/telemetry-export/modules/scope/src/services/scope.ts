import { badRequestError, conflictError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db, snowflake, type Organization } from '@mtsrc/telemetry-export-db';

class ScopeServiceImpl {
  async upsertOrganization(d: { ref: string; name?: string | null }) {
    return await db.organization.upsert({
      where: { ref: d.ref },
      create: { oid: snowflake.nextId(), id: d.ref, ref: d.ref, name: d.name },
      update: { name: d.name, archivedAt: null }
    });
  }

  async upsertProject(d: { organization: Organization; ref: string; name?: string | null }) {
    let existing = await db.project.findUnique({ where: { ref: d.ref } });
    if (existing && existing.organizationOid != d.organization.oid) {
      throw new ServiceError(
        conflictError({ message: 'The project ref belongs to another organization.' })
      );
    }

    return await db.project.upsert({
      where: { ref: d.ref },
      create: {
        oid: snowflake.nextId(),
        id: d.ref,
        ref: d.ref,
        name: d.name,
        organizationOid: d.organization.oid
      },
      update: { name: d.name, archivedAt: null }
    });
  }

  async upsertInstance(d: {
    organization: Organization;
    projectRef: string;
    ref: string;
    name?: string | null;
  }) {
    let project = await this.getProject({
      organization: d.organization,
      projectId: d.projectRef
    });

    let existing = await db.instance.findUnique({ where: { ref: d.ref } });
    if (existing && existing.organizationOid != d.organization.oid) {
      throw new ServiceError(
        conflictError({ message: 'The instance ref belongs to another organization.' })
      );
    }

    return await db.instance.upsert({
      where: { ref: d.ref },
      create: {
        oid: snowflake.nextId(),
        id: d.ref,
        ref: d.ref,
        name: d.name,
        organizationOid: d.organization.oid,
        projectOid: project.oid
      },
      update: { name: d.name, projectOid: project.oid, archivedAt: null }
    });
  }

  async archiveOrganization(d: { organization: Organization }) {
    return await db.organization.update({
      where: { oid: d.organization.oid },
      data: { archivedAt: d.organization.archivedAt ?? new Date() }
    });
  }

  async archiveProject(d: { organization: Organization; projectId: string }) {
    let project = await this.getProject({ ...d, includeArchived: true });

    return await db.project.update({
      where: { oid: project.oid },
      data: { archivedAt: project.archivedAt ?? new Date() }
    });
  }

  async archiveInstance(d: { organization: Organization; instanceId: string }) {
    let instance = await db.instance.findFirst({
      where: { id: d.instanceId, organizationOid: d.organization.oid }
    });
    if (!instance) throw new ServiceError(notFoundError('instance'));

    return await db.instance.update({
      where: { oid: instance.oid },
      data: { archivedAt: instance.archivedAt ?? new Date() }
    });
  }

  async getOrganization(d: { organizationId: string }) {
    let organization = await db.organization.findFirst({
      where: { OR: [{ id: d.organizationId }, { ref: d.organizationId }] }
    });
    if (!organization) throw new ServiceError(notFoundError('organization'));

    return organization;
  }

  async getProject(d: {
    organization: Organization;
    projectId: string;
    includeArchived?: boolean;
  }) {
    let project = await db.project.findFirst({
      where: {
        id: d.projectId,
        organizationOid: d.organization.oid,
        archivedAt: d.includeArchived ? undefined : null
      }
    });
    if (!project) throw new ServiceError(notFoundError('project'));

    return project;
  }

  async assertScopeIds(d: {
    organization: Organization;
    projectIds: string[];
    instanceIds: string[];
  }) {
    let projectIds = [...new Set(d.projectIds)];
    let instanceIds = [...new Set(d.instanceIds)];

    let [projects, instances] = await Promise.all([
      projectIds.length
        ? db.project.findMany({
            where: { id: { in: projectIds }, organizationOid: d.organization.oid },
            select: { id: true }
          })
        : [],
      instanceIds.length
        ? db.instance.findMany({
            where: { id: { in: instanceIds }, organizationOid: d.organization.oid },
            select: { id: true }
          })
        : []
    ]);

    let knownProjects = new Set(projects.map(project => project.id));
    let knownInstances = new Set(instances.map(instance => instance.id));

    let unknown = [
      ...projectIds.filter(id => !knownProjects.has(id)).map(id => `project ${id}`),
      ...instanceIds.filter(id => !knownInstances.has(id)).map(id => `instance ${id}`)
    ];

    if (unknown.length) {
      throw new ServiceError(
        badRequestError({
          message: `Unknown scope for this organization: ${unknown.slice(0, 5).join(', ')}.`,
          code: 'unknown_scope'
        })
      );
    }
  }
}

export let scopeService = Service.create('scopeService', () => new ScopeServiceImpl()).build();
