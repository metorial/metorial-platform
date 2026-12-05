import { isServiceError } from '@lowerdeck/error';
import { getConsumerAresInternalClient } from '@metorial/consumer-auth';
import { db } from '@metorial/db';
import { checkEdition } from '@metorial/editions';
import { getAiGateway } from '@metorial/module-ai-gateway';
import { getAgentTracking } from '@metorial/module-agent-tracking-sync';
import { nebula } from '@metorial/module-secrets/src/nebula';
import { voyager } from '@metorial/module-search';
import { db as subspaceDb } from '@metorial-subspace/db';
import {
  defineDeletionHandler,
  type DeletionHandlerContext,
  type DeletionHandlerResult
} from '../definitions/handler';
import { getDeletionScope } from '../lib/scope';

type AuxStatus = 'deleting' | 'deleted';
type AuxCall = () => Promise<AuxStatus>;

// Each call is polled to completion before the next starts. Unconfigured services yield no calls.
let runCalls = async (
  cursor: DeletionHandlerContext['cursor'],
  calls: AuxCall[]
): Promise<DeletionHandlerResult> => {
  let index = Number(cursor?.index ?? 0);
  if (index >= calls.length) return { hasMore: false };

  let status = await calls[index]!();
  if (status === 'deleting') {
    return { hasMore: true, waiting: true, cursor: { index } };
  }

  return { hasMore: true, cursor: { index: index + 1 }, deleted: 1 };
};

let scopedRefs = async (ctx: DeletionHandlerContext) => {
  let { deletion, organization } = ctx;
  let scope = await getDeletionScope(deletion);

  let projects = scope.projectOids.length
    ? await db.project.findMany({
        where: { oid: { in: scope.projectOids } },
        orderBy: { oid: 'asc' }
      })
    : [];
  let instances = scope.instanceOids.length
    ? await db.instance.findMany({
        where: { oid: { in: scope.instanceOids } },
        include: { project: true },
        orderBy: { oid: 'asc' }
      })
    : [];

  return { organization, projects, instances, scope };
};

let GATEWAY_AND_TRACKING_SCOPES = ['organization', 'project', 'instance'] as const;

export let aiGatewayDeletionHandler = defineDeletionHandler({
  key: 'platform.aiGateway',
  scopes: [...GATEWAY_AND_TRACKING_SCOPES],
  stages: ['purge'],
  after: ['federation.billing'],
  run: async ctx => {
    let gateway = getAiGateway();
    if (!gateway) return { hasMore: false };

    let { deletion, organization, project, instance } = ctx;
    let organizationId = organization.id;

    let call: AuxCall =
      deletion.resourceType === 'organization'
        ? async () => (await gateway.organization.erase({ organizationId })).status
        : deletion.resourceType === 'project'
          ? async () =>
              (await gateway.project.erase({ organizationId, projectId: project!.id })).status
          : async () =>
              (await gateway.instance.erase({ organizationId, instanceId: instance!.id }))
                .status;

    return runCalls(ctx.cursor, [call]);
  }
});

export let agentTrackingDeletionHandler = defineDeletionHandler({
  key: 'platform.agentTracking',
  scopes: [...GATEWAY_AND_TRACKING_SCOPES],
  stages: ['purge'],
  run: async ctx => {
    let tracking = getAgentTracking();
    if (!tracking) return { hasMore: false };

    let { deletion, organization, project, instance } = ctx;
    let organizationId = organization.id;

    let call: AuxCall =
      deletion.resourceType === 'organization'
        ? async () => (await tracking.organization.erase({ organizationId })).status
        : deletion.resourceType === 'project'
          ? async () =>
              (await tracking.project.erase({ organizationId, projectId: project!.id })).status
          : async () =>
              (await tracking.instance.erase({ organizationId, instanceId: instance!.id }))
                .status;

    return runCalls(ctx.cursor, [call]);
  }
});

let ignoreGone = async (call: Promise<unknown>): Promise<AuxStatus> => {
  try {
    await call;
  } catch (err) {
    if (!(isServiceError(err) && err.data.code === 'not_found')) throw err;
  }
  return 'deleted';
};

export let genesisDeletionHandler = defineDeletionHandler({
  key: 'platform.genesis',
  scopes: ['organization', 'project', 'instance'],
  stages: ['purge'],
  after: ['federation.billing'],
  run: async ctx => {
    let sandbox = checkEdition('cloud') ? await import('@metorial/module-sandbox') : null;
    if (!sandbox) return { hasMore: false };

    let { getRegional, sandboxTenantInclude } = sandbox;
    let { scope } = await scopedRefs(ctx);

    // Tenants are per project, so an instance purge removes its machines and disks individually.
    if (ctx.deletion.resourceType === 'instance') {
      let where = { instanceOid: { in: scope.instanceOids } };
      let include = { tenant: { include: sandboxTenantInclude } };

      let machines = await db.sandboxMachine.findMany({
        where: { ...where, status: 'active' },
        include,
        orderBy: { oid: 'asc' }
      });
      let disks = await db.sandboxDisk.findMany({
        where: { ...where, status: 'active', type: 'standard' },
        include,
        orderBy: { oid: 'asc' }
      });

      return runCalls(ctx.cursor, [
        ...machines.map(machine => () => {
          let { genesis, tenantId } = getRegional(machine.tenant);
          return ignoreGone(genesis.machine.terminate({ tenantId, machineId: machine.id }));
        }),
        ...disks.map(disk => () => {
          let { genesis, tenantId } = getRegional(disk.tenant);
          return ignoreGone(genesis.disk.delete({ tenantId, diskId: disk.id }));
        })
      ]);
    }

    let tenants = await db.sandboxTenant.findMany({
      where: { projectOid: { in: scope.projectOids } },
      include: sandboxTenantInclude,
      orderBy: { oid: 'asc' }
    });

    return runCalls(
      ctx.cursor,
      tenants.map(tenant => async () => {
        let { genesis, tenantId } = getRegional(tenant);
        return (await genesis.tenant.delete({ tenantId })).status;
      })
    );
  }
});

export let consumerAuthDeletionHandler = defineDeletionHandler({
  key: 'platform.consumerAuth',
  scopes: ['organization'],
  stages: ['purge'],
  run: async ctx => {
    let tenants = await db.consumerAuthTenant.findMany({
      where: { organizationOid: ctx.organization.oid, aresAppId: { not: null } },
      orderBy: { oid: 'asc' }
    });
    if (!tenants.length || !process.env.ARES_INTERNAL_URL) return { hasMore: false };

    let ares = getConsumerAresInternalClient();
    return runCalls(
      ctx.cursor,
      tenants.map(
        tenant => async () => (await ares.app.delete({ appId: tenant.aresAppId! })).status
      )
    );
  }
});

// The search index is keyed by four different tenant id forms, so every one a scope maps to is purged.
export let searchDeletionHandler = defineDeletionHandler({
  key: 'platform.search',
  scopes: ['organization', 'project', 'instance'],
  stages: ['purge'],
  after: ['integrations.aux'],
  run: async ctx => {
    if (!voyager) return { hasMore: false };
    let client = voyager;

    let { scope, instances } = await scopedRefs(ctx);

    let subspaceTenants = scope.projectOids.length
      ? await subspaceDb.tenant.findMany({
          where: { projectOid: { in: scope.projectOids } },
          select: { id: true },
          orderBy: { oid: 'asc' }
        })
      : [];

    let tenantIds = [
      ...instances.map(instance => instance.id),
      ...scope.projectOids.map(oid => `mte-pro-${oid}`),
      ...subspaceTenants.map(tenant => tenant.id)
    ];

    return runCalls(
      ctx.cursor,
      tenantIds.map(tenantId => async () => (await client.tenant.purge({ tenantId })).status)
    );
  }
});

// Runs after everything that may still read or write secrets (the gateway disables its own).
export let secretsDeletionHandler = defineDeletionHandler({
  key: 'platform.secrets',
  scopes: ['organization', 'project'],
  stages: ['purge'],
  after: [
    'core.db',
    'integrations.db',
    'integrations.aux',
    'platform.aiGateway',
    'platform.genesis',
    'platform.search'
  ],
  run: async ctx => {
    if (!process.env.NEBULA_API_URL) return { hasMore: false };

    let { scope } = await scopedRefs(ctx);
    let projects = await db.project.findMany({
      where: { oid: { in: scope.projectOids }, nebulaTenantId: { not: null } },
      select: { nebulaTenantId: true },
      orderBy: { oid: 'asc' }
    });

    return runCalls(
      ctx.cursor,
      projects.map(
        project => async () =>
          (await nebula.tenant.delete({ tenantId: project.nebulaTenantId! })).status
      )
    );
  }
});
