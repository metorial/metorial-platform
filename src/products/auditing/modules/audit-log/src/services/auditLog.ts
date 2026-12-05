import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import { resolveSystemActor } from '@metorial/audit-scope';
import { checkEdition } from '@metorial/editions';
import { db, getImageUrl, Prisma } from '@metorial/db';

let cloud = checkEdition('cloud') ? await import('@metorial/audit-models') : undefined;

let auditLogInclude = {
  event: true,
  organization: true,
  instance: true,
  organizationActor: {
    include: {
      member: true,
      consumerProfile: {
        select: {
          id: true,
          status: true,
          name: true,
          email: true,
          instance: {
            select: {
              id: true
            }
          }
        }
      }
    }
  }
} satisfies Prisma.AuditLogInclude;

type AuditLogWithRelations = Prisma.AuditLogGetPayload<{
  include: typeof auditLogInclude;
}>;

class AuditLogService {
  private async getOrganization(organizationId: string) {
    let organization = await db.organization.findFirst({
      where: {
        OR: [
          { id: organizationId },
          { slug: organizationId },
          { previousSlugs: { has: organizationId } }
        ],
        status: 'active'
      }
    });
    if (!organization) {
      throw new ServiceError(notFoundError('organization', organizationId));
    }

    return organization;
  }

  async hydrateAuditLogs(auditLogs: AuditLogWithRelations[], organizationOid: bigint) {
    let eventIds = auditLogs.map(auditLog => auditLog.event?.id ?? auditLog.id);
    let consumerProfileIds = [
      ...new Set(
        auditLogs.flatMap(auditLog =>
          auditLog.actorType == 'consumer_profile' && auditLog.actorId
            ? [auditLog.actorId]
            : []
        )
      )
    ];
    let resourceActorIds = [
      ...new Set(
        auditLogs.flatMap(auditLog =>
          auditLog.actorType == 'resource_actor' && auditLog.actorId ? [auditLog.actorId] : []
        )
      )
    ];
    let [auditEvents, consumerProfiles, resourceActors] = await Promise.all([
      cloud ? cloud.getAuditEventsByIds(eventIds) : [],
      consumerProfileIds.length
        ? db.consumerProfile.findMany({
            where: {
              id: { in: consumerProfileIds },
              organizationOid
            },
            select: {
              id: true,
              status: true,
              name: true,
              email: true,
              instance: {
                select: {
                  id: true
                }
              },
              organizationActor: {
                select: {
                  id: true
                }
              }
            }
          })
        : [],
      resourceActorIds.length
        ? db.resourceActor.findMany({
            where: {
              id: { in: resourceActorIds },
              project: { organizationOid }
            },
            select: {
              id: true,
              type: true,
              name: true,
              identifier: true
            }
          })
        : []
    ]);
    let auditEventsById = new Map(auditEvents.map(event => [event._id, event]));
    let consumerProfilesById = new Map(
      consumerProfiles.map(consumerProfile => [consumerProfile.id, consumerProfile])
    );
    let resourceActorsById = new Map(
      resourceActors.map(resourceActor => [resourceActor.id, resourceActor])
    );

    return await Promise.all(
      auditLogs.map(async auditLog => {
        let auditEvent = auditEventsById.get(auditLog.event?.id ?? auditLog.id);
        let systemActor =
          auditLog.actorType == 'system' ? resolveSystemActor(auditLog.actorId) : undefined;
        let actorRecord =
          auditLog.actorType == 'org_actor' && auditLog.organizationActor
            ? {
                object: 'organization_actor' as const,
                id: auditLog.organizationActor.id,
                type: auditLog.organizationActor.type,
                name: auditLog.organizationActor.name,
                email: auditLog.organizationActor.email,
                imageUrl: await getImageUrl(auditLog.organizationActor),
                member: auditLog.organizationActor.member
                  ? {
                      id: auditLog.organizationActor.member.id,
                      status: auditLog.organizationActor.member.status,
                      role: auditLog.organizationActor.member.role
                    }
                  : undefined,
                consumerProfile: auditLog.organizationActor.consumerProfile
                  ? {
                      id: auditLog.organizationActor.consumerProfile.id,
                      status: auditLog.organizationActor.consumerProfile.status,
                      name: auditLog.organizationActor.consumerProfile.name,
                      email: auditLog.organizationActor.consumerProfile.email,
                      instanceId: auditLog.organizationActor.consumerProfile.instance.id
                    }
                  : undefined
              }
            : auditLog.actorType == 'consumer_profile' && auditLog.actorId
              ? (() => {
                  let consumerProfile = consumerProfilesById.get(auditLog.actorId);
                  return consumerProfile
                    ? {
                        object: 'consumer_profile' as const,
                        id: consumerProfile.id,
                        status: consumerProfile.status,
                        name: consumerProfile.name,
                        email: consumerProfile.email,
                        instanceId: consumerProfile.instance.id,
                        organizationActorId: consumerProfile.organizationActor?.id ?? null
                      }
                    : undefined;
                })()
              : auditLog.actorType == 'resource_actor' && auditLog.actorId
                ? (() => {
                    let resourceActor = resourceActorsById.get(auditLog.actorId);
                    return resourceActor
                      ? {
                          object: 'resource_actor' as const,
                          id: resourceActor.id,
                          type: resourceActor.type,
                          name: resourceActor.name,
                          identifier: resourceActor.identifier
                        }
                      : undefined;
                  })()
                : auditLog.actorType == 'system'
                  ? { object: 'system_actor' as const, ...systemActor! }
                  : undefined;

        return {
          id: auditLog.id,
          eventId: auditLog.event?.id ?? auditLog.id,
          resource: auditLog.resource,
          action: auditLog.action,
          organizationId: auditLog.organization.id,
          instanceId: auditLog.instance?.id,
          organizationActorId: auditLog.organizationActor?.id,
          actor: auditLog.actorType
            ? {
                type: auditLog.actorType,
                id: systemActor?.key ?? auditLog.actorId,
                metadata: auditLog.actorMetadata,
                record: actorRecord
              }
            : undefined,
          context: {
            ip: auditLog.ip,
            ua: auditLog.ua
          },
          payload: cloud ? auditEvent?.payload : (auditLog.payload ?? undefined),
          previousAttributes: cloud
            ? auditEvent?.previousAttributes
            : (auditLog.previousAttributes ?? undefined),
          recordedAt: auditLog.recordedAt
        };
      })
    );
  }

  async listAuditLogs(d: { organizationId: string }) {
    let organization = await this.getOrganization(d.organizationId);

    return Paginator.create(
      ({ prisma }) =>
        prisma(async opts =>
          db.auditLog.findMany({
            ...opts,
            where: {
              organizationOid: organization.oid
            },
            include: auditLogInclude
          })
        ),
      { defaultOrder: 'desc' }
    ).mapAll(auditLogs => this.hydrateAuditLogs(auditLogs, organization.oid));
  }

  async listAuditLogsForStream(d: {
    organizationOid: bigint;
    recordedAtGte: Date;
    afterOid?: bigint | null;
    limit: number;
  }) {
    let auditLogs = await db.auditLog.findMany({
      where: {
        organizationOid: d.organizationOid,
        recordedAt: { gte: d.recordedAtGte },
        oid: d.afterOid == null ? undefined : { gt: d.afterOid }
      },
      include: auditLogInclude,
      orderBy: { oid: 'asc' },
      take: Math.min(d.limit, 100)
    });

    return {
      items: await this.hydrateAuditLogs(auditLogs, d.organizationOid),
      lastAuditLogOid: auditLogs.at(-1)?.oid ?? null
    };
  }

  async listAuditLogsForExport(d: {
    organizationOid: bigint;
    recordedAtGte: Date;
    afterOid?: bigint | null;
    limit: number;
  }) {
    let auditLogs = await db.auditLog.findMany({
      where: {
        organizationOid: d.organizationOid,
        recordedAt: { gte: d.recordedAtGte },
        oid: d.afterOid == null ? undefined : { gt: d.afterOid }
      },
      include: {
        ...auditLogInclude,
        instance: { include: { project: true } }
      },
      orderBy: { oid: 'asc' },
      take: Math.min(d.limit, 500)
    });

    let hydrated = await this.hydrateAuditLogs(auditLogs, d.organizationOid);

    return auditLogs.map((auditLog, index) => ({
      oid: auditLog.oid,
      instance: auditLog.instance,
      auditLog: hydrated[index]!
    }));
  }

  async getAuditLog(d: { organizationId: string; auditLogId: string }) {
    let organization = await this.getOrganization(d.organizationId);
    let auditLog = await db.auditLog.findFirst({
      where: {
        id: d.auditLogId,
        organizationOid: organization.oid
      },
      include: auditLogInclude
    });
    if (!auditLog) {
      throw new ServiceError(notFoundError('audit_log', d.auditLogId));
    }

    let [hydratedAuditLog] = await this.hydrateAuditLogs([auditLog], organization.oid);
    return hydratedAuditLog!;
  }
}

export let auditLogService = Service.create(
  'auditLogService',
  () => new AuditLogService()
).build();

export type AuditLog = Awaited<ReturnType<typeof auditLogService.getAuditLog>>;
