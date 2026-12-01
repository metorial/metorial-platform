import { conflictError, forbiddenError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import { createSlugGenerator } from '@lowerdeck/slugify';
import {
  metorialResourceService,
  setTenantScopeSuspended,
  terminateTenantScope,
  subspaceScopeService,
  tenantService
} from '@metorial-subspace/module-tenant';
import type { AuditScope } from '@metorial/audit-scope';
import {
  addAfterTransactionHook,
  addAwaitedAfterTransactionHook,
  db,
  ID,
  Organization,
  OrganizationActor,
  OrganizationMember,
  Project,
  ProjectStatus,
  withTransaction
} from '@metorial/db';
import { Fabric, type FabricEvents } from '@metorial/fabric';
import { generateCode } from '@metorial/id';
import { isAiReviewConfigured } from '@metorial/shared-settings';
import {
  cancelResourceDeletion,
  ResourceDeletionRequest,
  scheduleResourceDeletion
} from '../internal/resourceDeletionLedger';
import { syncBrandQueue } from '../queues/syncBrand';
import { instanceService } from './instance';

let getProjectSlug = createSlugGenerator(
  async slug =>
    !(await db.project.findFirst({
      where: {
        OR: [{ slug }, { previousSlugs: { has: slug } }]
      }
    }))
);

let getNextPreviousSlugs = (d: {
  previousSlugs: string[];
  currentSlug: string;
  nextSlug: string;
}) => {
  return Array.from(
    new Set([...d.previousSlugs.filter(slug => slug !== d.nextSlug), d.currentSlug])
  );
};

class ProjectService {
  private async ensureProjectActive(project: Project) {
    if (project.status !== 'active') {
      throw new ServiceError(
        forbiddenError({
          message: 'Cannot perform this action on a deleted project'
        })
      );
    }
  }

  private async reclaimProjectSlugOrThrow(d: { slug: string; project?: Project }) {
    await withTransaction(
      async db => {
        let currentSlugProject = await db.project.findFirst({
          where: {
            slug: d.slug,
            id: d.project ? { not: d.project.id } : undefined
          }
        });

        if (currentSlugProject) {
          throw new ServiceError(
            conflictError({
              message: 'A project with this slug already exists'
            })
          );
        }

        let previousSlugProjects = await db.project.findMany({
          where: {
            previousSlugs: { has: d.slug },
            id: d.project ? { not: d.project.id } : undefined
          },
          select: {
            oid: true,
            previousSlugs: true
          }
        });

        for (let project of previousSlugProjects) {
          await db.project.update({
            where: { oid: project.oid },
            data: {
              previousSlugs: project.previousSlugs.filter(slug => slug !== d.slug)
            }
          });
        }
      },
      { ifExists: true }
    );
  }

  async createProject(d: {
    organization: Organization;
    auditScope: AuditScope;
    input: {
      name: string;
      magicMcpSessionDurationMinutes?: number;
    };
  }) {
    return await withTransaction(async db => {
      await Fabric.fire('organization.project.created:before', d);

      let isInitial = d.input.name === d.organization.name;
      let aiReviewConfigured = isAiReviewConfigured();

      let project = await db.project.create({
        data: {
          id: await ID.generateId('project'),
          status: 'active',
          slug: await getProjectSlug({
            input: isInitial ? d.organization.slug : `${d.input.name}-${generateCode(3)}`
          }),
          name: d.input.name,
          magicMcpSessionDurationMinutes: d.input.magicMcpSessionDurationMinutes,
          autoAddOrganizationMembersToPortals: true,
          aiAnalysisEnabled: aiReviewConfigured,
          usageReviewsEnabled: aiReviewConfigured,
          allowOrganizationMemberFullSkillAccess: true,
          allowApiAccessToConsumerOwnedResources: false,
          allowMemberAccessToConsumerOwnedResources: false,
          hidePublicRemoteProviders: true,
          sessionlessMcpEnabled: true,
          organizationOid: d.organization.oid
        },
        include: {
          organization: true
        }
      });

      // The instance copies itself, and its own copy pulls the project along.
      await instanceService.createInstance({
        project,
        organization: d.organization,
        auditScope: d.auditScope,
        input: {
          name: `Production`,
          type: 'production',
          isInitial
        }
      });

      await addAfterTransactionHook(() => syncBrandQueue.add({ projectId: project.id }));

      await Fabric.fire('organization.project.created:after', {
        organization: d.organization,
        input: d.input,
        project,
        auditScope: d.auditScope
      });

      return project;
    });
  }

  async updateProject(d: {
    project: Project;
    organization: Organization;
    auditScope: AuditScope;
    input: {
      name?: string;
      slug?: string;
      hidePublicRemoteProviders?: boolean;
      onlyAllowTrustedProviders?: boolean;
      magicMcpSessionDurationMinutes?: number;
    };
  }) {
    await this.ensureProjectActive(d.project);

    return await withTransaction(async db => {
      await Fabric.fire('organization.project.updated:before', d);

      if (d.input.slug && d.input.slug !== d.project.slug) {
        await this.reclaimProjectSlugOrThrow({
          slug: d.input.slug,
          project: d.project
        });
      }

      let project = await db.project.update({
        where: { oid: d.project.oid },
        data: {
          name: d.input.name,
          slug: d.input.slug,
          previousSlugs:
            d.input.slug && d.input.slug !== d.project.slug
              ? getNextPreviousSlugs({
                  previousSlugs: d.project.previousSlugs ?? [],
                  currentSlug: d.project.slug,
                  nextSlug: d.input.slug
                })
              : undefined,
          hidePublicRemoteProviders: d.input.hidePublicRemoteProviders,
          onlyAllowTrustedProviders: d.input.onlyAllowTrustedProviders,
          magicMcpSessionDurationMinutes: d.input.magicMcpSessionDurationMinutes
        },
        include: {
          organization: true
        }
      });

      await addAfterTransactionHook(() => syncBrandQueue.add({ projectId: project.id }));

      await Fabric.fire('organization.project.updated:after', {
        organization: d.organization,
        input: d.input,
        project,
        previousProject: d.project,
        auditScope: d.auditScope
      });

      await addAwaitedAfterTransactionHook(async () => {
        await metorialResourceService.syncProject(project);

        if (d.input.hidePublicRemoteProviders !== undefined) {
          let { tenant } = await subspaceScopeService.ensureForProject(project);

          await tenantService.updateTenantPublicRemoteProviderVisibility({
            tenant,
            hidePublicRemoteProviders: d.input.hidePublicRemoteProviders
          });
          await subspaceScopeService.clearProjectScopeCache(project);
        }
      });

      return project;
    });
  }

  async deleteProject(
    d: {
      project: Project;
      organization: Organization;
      auditScope: AuditScope;
      verification?: FabricEvents['organization.project.deleted:before']['verification'];
    } & Partial<ResourceDeletionRequest>
  ) {
    await this.ensureProjectActive(d.project);

    await Fabric.fire('organization.project.deleted:before', {
      organization: d.organization,
      project: d.project,
      source: d.source ?? 'dashboard',
      verification: d.verification,
      auditScope: d.auditScope
    });

    return await withTransaction(async db => {
      let updated = await db.project.updateMany({
        where: { oid: d.project.oid, status: 'active' },
        data: { status: 'pending_deletion', deletedAt: new Date() }
      });
      if (!updated.count) {
        throw new ServiceError(
          conflictError({ message: 'The project was changed concurrently, try again' })
        );
      }

      let project = await db.project.findUniqueOrThrow({ where: { oid: d.project.oid } });

      await scheduleResourceDeletion({
        resourceType: 'project',
        resourceId: project.id,
        nameSnapshot: project.name,
        organizationOid: d.organization.oid,
        projectOid: project.oid,
        source: d.source ?? 'dashboard',
        reason: d.reason,
        immediate: d.immediate,
        requestedByActorOid: d.requestedByActorOid ?? d.auditScope.organizationActorOid,
        requestedByAdminId: d.requestedByAdminId
      });

      await addAfterTransactionHook(async () => {
        await terminateTenantScope({ projectId: project.id });
        await setTenantScopeSuspended({ projectId: project.id, suspended: true });
      });
      await addAfterTransactionHook(() =>
        Fabric.fire('organization.project.deleted:after', {
          organization: d.organization,
          project: { ...project, organization: d.organization },
          auditScope: d.auditScope
        })
      );
      await addAwaitedAfterTransactionHook(() => metorialResourceService.syncProject(project));

      return { ...project, organization: d.organization };
    });
  }

  async restoreProject(d: {
    project: Project;
    organization: Organization;
    auditScope: AuditScope;
  }) {
    if (d.project.status !== 'pending_deletion') {
      throw new ServiceError(
        forbiddenError({ message: 'Only projects pending deletion can be restored' })
      );
    }
    if (d.organization.status === 'pending_deletion' || d.organization.status === 'deleted') {
      throw new ServiceError(
        forbiddenError({ message: 'Restore the organization before restoring this project' })
      );
    }

    return await withTransaction(async db => {
      await cancelResourceDeletion({ resourceType: 'project', resourceId: d.project.id });

      let project = await db.project.update({
        where: { oid: d.project.oid },
        data: { status: 'active', deletedAt: null }
      });

      await addAfterTransactionHook(() =>
        setTenantScopeSuspended({ projectId: project.id, suspended: false })
      );
      await addAfterTransactionHook(() =>
        Fabric.fire('organization.project.restored:after', {
          organization: d.organization,
          project,
          auditScope: d.auditScope
        })
      );
      await addAwaitedAfterTransactionHook(() => metorialResourceService.syncProject(project));

      return { ...project, organization: d.organization };
    });
  }

  async getProjectById(d: {
    organization: Organization;
    projectId: string;
    actor: OrganizationActor;
    member: OrganizationMember | undefined;
    statuses?: ProjectStatus[];
  }) {
    let project = await db.project.findFirst({
      where: {
        OR: [
          { id: d.projectId },
          { slug: d.projectId },
          { previousSlugs: { has: d.projectId } }
        ],
        organizationOid: d.organization.oid,
        status: d.statuses ? { in: d.statuses } : 'active'
      },
      include: {
        organization: true
      }
    });
    if (!project) throw new ServiceError(notFoundError('project', d.projectId));

    return project;
  }

  async listProjects(d: {
    organization: Organization;
    actor: OrganizationActor;
    member: OrganizationMember | undefined;
    projectIds?: string[];
    teamIds?: string[];
  }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.project.findMany({
            ...opts,
            where: {
              organizationOid: d.organization.oid,
              status: 'active',
              OR: d.projectIds
                ? [
                    { id: { in: d.projectIds } },
                    { slug: { in: d.projectIds } },
                    { previousSlugs: { hasSome: d.projectIds } }
                  ]
                : undefined
            },
            include: {
              organization: true
            }
          })
      )
    );
  }

  async getAllProjects(d: {
    organization: Organization;
    actor: OrganizationActor;
    member: OrganizationMember | undefined;
  }) {
    return await db.project.findMany({
      where: {
        organizationOid: d.organization.oid,
        status: 'active'
      },
      include: {
        organization: true,
        instances: { where: { status: 'active' } }
      }
    });
  }

  async getManyProjectsByIds(d: { organization: Organization; projectIds: string[] }) {
    let projects = await db.project.findMany({
      where: {
        organizationOid: d.organization.oid,
        status: 'active',
        OR: [
          { id: { in: d.projectIds } },
          { slug: { in: d.projectIds } },
          { previousSlugs: { hasSome: d.projectIds } }
        ]
      },
      include: {
        organization: true
      }
    });

    return projects;
  }
}

export let projectService = Service.create(
  'projectService',
  () => new ProjectService()
).build();
