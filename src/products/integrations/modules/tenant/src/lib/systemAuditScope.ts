import { db } from '@metorial-subspace/db';
import {
  createSystemAuditActor,
  type AuditScope,
  type SystemActorKey
} from '@metorial/audit-scope';
import { LRUCache } from 'lru-cache';

let ORGANIZATION_OID_CACHE_MAX_ENTRIES = 10_000;

let organizationOidByInstanceOid = new LRUCache<bigint, bigint>({
  max: ORGANIZATION_OID_CACHE_MAX_ENTRIES
});
let organizationOidByProjectOid = new LRUCache<bigint, bigint>({
  max: ORGANIZATION_OID_CACHE_MAX_ENTRIES
});

export let resolveOrganizationOidForInstance = async (instanceOid: bigint) => {
  let cached = organizationOidByInstanceOid.get(instanceOid);
  if (cached !== undefined) return cached;

  let instance = await db.instance.findUnique({
    where: { oid: instanceOid },
    select: { organizationOid: true }
  });
  if (!instance) return null;

  organizationOidByInstanceOid.set(instanceOid, instance.organizationOid);
  return instance.organizationOid;
};

export let resolveOrganizationOidForProject = async (projectOid: bigint) => {
  let cached = organizationOidByProjectOid.get(projectOid);
  if (cached !== undefined) return cached;

  let project = await db.project.findUnique({
    where: { oid: projectOid },
    select: { organizationOid: true }
  });
  if (!project) return null;

  organizationOidByProjectOid.set(projectOid, project.organizationOid);
  return project.organizationOid;
};

export let getSubspaceSystemAuditScope = async (d: {
  job: SystemActorKey;
  instanceOid?: bigint | null;
  projectOid?: bigint | null;
  metadata?: Record<string, string | number | boolean | null>;
}): Promise<AuditScope | null> => {
  let actor = createSystemAuditActor({ job: d.job, metadata: d.metadata });

  if (d.instanceOid != null) {
    let organizationOid = await resolveOrganizationOidForInstance(d.instanceOid);
    if (organizationOid !== null) {
      return {
        organizationOid,
        instanceOid: d.instanceOid,
        actor,
        context: { ip: '' }
      };
    }
  }

  if (d.projectOid != null) {
    let organizationOid = await resolveOrganizationOidForProject(d.projectOid);
    if (organizationOid !== null) {
      return { organizationOid, actor, context: { ip: '' } };
    }
  }

  return null;
};
