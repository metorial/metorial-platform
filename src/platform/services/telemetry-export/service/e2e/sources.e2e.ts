import { expectServiceError, uniqueId } from '@metorial/e2e';
import { describe, expect, it } from 'vitest';
import { telemetryExport } from './support/client';
import {
  createDatadogDestination,
  createTenant,
  subscribeAuditLogs,
  useTenant
} from './support/fixtures';

describe('telemetry-export sources', () => {
  let tenant = useTenant();

  it('lists every source kind, inactive until configured', async () => {
    let sources = await telemetryExport.source.list({ organizationId: tenant.organizationId });

    expect(sources.map(source => source.kind)).toEqual([
      'audit_logs',
      'agent_tracking',
      'ai_gateway'
    ]);
    expect(sources.find(source => source.kind == 'audit_logs')).toMatchObject({
      object: 'telemetry_export#source',
      id: null,
      available: true,
      status: 'inactive',
      scopeLevel: 'organization',
      filter: {},
      destinationIds: [],
      targets: []
    });
    expect(sources.find(source => source.kind == 'agent_tracking')).toMatchObject({
      available: false,
      scopeLevel: 'instance'
    });
  });

  it('activates a source and attaches destinations as targets', async () => {
    let first = await createDatadogDestination(tenant);
    let second = await createDatadogDestination(tenant);

    let source = await subscribeAuditLogs(tenant, [
      first.destination.id,
      second.destination.id
    ]);
    expect(source).toMatchObject({ status: 'active', available: true });
    expect(source.id).toBeTruthy();
    expect(source.destinationIds).toEqual([first.destination.id, second.destination.id]);
    expect(source.targets).toHaveLength(2);
    expect(source.targets[0]).toMatchObject({
      object: 'telemetry_export#target',
      sourceKind: 'audit_logs',
      health: 'healthy',
      pendingBatchCount: 0,
      deliveredRecordCount: 0
    });

    let destination = await telemetryExport.destination.get({
      organizationId: tenant.organizationId,
      destinationId: first.destination.id
    });
    expect(destination.sourceKinds).toEqual(['audit_logs']);

    let detached = await subscribeAuditLogs(tenant, [second.destination.id]);
    expect(detached.destinationIds).toEqual([second.destination.id]);

    let targets = await telemetryExport.source.listTargets({
      organizationId: tenant.organizationId,
      kind: 'audit_logs'
    });
    expect(targets.map(target => target.destinationId)).toEqual([second.destination.id]);
  });

  it('keeps an existing target cursor when destinations are re-sent', async () => {
    let { destination } = await createDatadogDestination(tenant);
    let initial = await subscribeAuditLogs(tenant, [destination.id]);

    let resent = await subscribeAuditLogs(tenant, [destination.id, destination.id]);
    expect(resent.targets.map(target => target.id)).toEqual(
      initial.targets.map(target => target.id)
    );
  });

  it('stores a normalized filter and validates its scope ids', async () => {
    let source = await telemetryExport.source.update({
      organizationId: tenant.organizationId,
      kind: 'audit_logs',
      filter: {
        projectIds: [tenant.project.id, tenant.project.id],
        instanceIds: [],
        types: ['organization_member.create']
      }
    });
    expect(source.filter).toEqual({
      projectIds: [tenant.project.id],
      types: ['organization_member.create']
    });
    expect(source.status).toBe('inactive');

    let other = await createTenant();
    await expectServiceError(
      telemetryExport.source.update({
        organizationId: tenant.organizationId,
        kind: 'audit_logs',
        filter: { projectIds: [other.project.id] }
      }),
      'unknown_scope'
    );
    await expectServiceError(
      telemetryExport.source.update({
        organizationId: tenant.organizationId,
        kind: 'audit_logs',
        filter: { instanceIds: [uniqueId('inst')] }
      }),
      'unknown_scope'
    );
  });

  it('refuses sources that are not available yet', async () => {
    await expectServiceError(
      telemetryExport.source.update({
        organizationId: tenant.organizationId,
        kind: 'agent_tracking',
        status: 'active'
      }),
      'source_not_available'
    );
    await expectServiceError(
      telemetryExport.source.update({
        organizationId: tenant.organizationId,
        kind: 'ai_gateway',
        status: 'active'
      }),
      'source_not_available'
    );
  });

  it('refuses destinations of another organization', async () => {
    let other = await createTenant();
    let { destination } = await createDatadogDestination(other);

    await expectServiceError(subscribeAuditLogs(tenant, [destination.id]), 'not_found');

    let source = await telemetryExport.source.get({
      organizationId: tenant.organizationId,
      kind: 'audit_logs'
    });
    expect(source.destinationIds).toEqual([]);
  });

  it('refuses deleted destinations', async () => {
    let { destination } = await createDatadogDestination(tenant);
    await telemetryExport.destination.delete({
      organizationId: tenant.organizationId,
      destinationId: destination.id
    });

    await expectServiceError(subscribeAuditLogs(tenant, [destination.id]), 'not_found');
  });

  it('needs a configured source to list targets', async () => {
    await expectServiceError(
      telemetryExport.source.listTargets({
        organizationId: tenant.organizationId,
        kind: 'audit_logs'
      }),
      'not_found'
    );
  });
});
