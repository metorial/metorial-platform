import { conflictError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { Instance, Organization, Project } from '@mtsrc/agent-tracking-db';
import { db } from '@mtsrc/agent-tracking-db';
import { snowflake } from '@mtsrc/agent-tracking-db';
import { Events } from '@mtsrc/agent-tracking-events';
import type { InstanceSettings } from '@mtsrc/agent-tracking-spec';
import { scopeErasingError } from '../lib/errors';
import { mergeClassification, mergeSettings } from '../lib/settings';

let include = { project: true } as const;

let isUniqueViolation = (error: unknown) =>
  (error as { code?: string } | null)?.code == 'P2002';

class InstanceServiceImpl {
  async upsertInstance(d: {
    organization: Organization;
    project: Project;
    input: {
      ref: string;
      name?: string | null;
      skewBoundSeconds?: number;
      backfillMaxAgeDays?: number | null;
      settings?: InstanceSettings;
    };
  }) {
    // An upsert that includes a relation is a read and a write, not one statement, so two
    // first upserts of a ref can race; the loser runs again and finds the winner's row.
    let instance = await this.writeInstance(d).catch(error => {
      if (!isUniqueViolation(error)) throw error;
      return this.writeInstance(d);
    });

    await Events.fire('scope.instance.changed:after', {
      organizationId: d.organization.id,
      instanceId: instance.id,
      change: 'upserted'
    });

    return instance;
  }

  private async writeInstance(d: Parameters<InstanceServiceImpl['upsertInstance']>[0]) {
    let existing = await db.instance.findUnique({ where: { ref: d.input.ref } });
    if (existing) this.assertInstanceChangeable(existing, d);

    let settings = mergeSettings(existing?.settings, {
      ...d.input.settings,
      classification: mergeClassification(
        existing?.settings.classification,
        d.input.settings?.classification
      )
    });

    return await db.instance.upsert({
      where: { ref: d.input.ref },
      create: {
        oid: snowflake.nextId(),
        id: d.input.ref,
        ref: d.input.ref,
        name: d.input.name,
        skewBoundSeconds: d.input.skewBoundSeconds,
        backfillMaxAgeDays: d.input.backfillMaxAgeDays,
        recordRetentionDays: d.project.recordRetentionDays,
        contentRetentionDays: d.project.contentRetentionDays,
        usageRetentionDays: d.project.usageRetentionDays,
        settings,
        organizationOid: d.organization.oid,
        projectOid: d.project.oid
      },
      update: {
        name: d.input.name,
        skewBoundSeconds: d.input.skewBoundSeconds,
        backfillMaxAgeDays: d.input.backfillMaxAgeDays,
        settings,
        archivedAt: null
      },
      include
    });
  }

  async getInstanceById(d: {
    organization: Organization;
    instanceId: string;
    includeArchived?: boolean;
  }) {
    let instance = await db.instance.findFirst({
      where: {
        OR: [{ id: d.instanceId }, { ref: d.instanceId }],
        organizationOid: d.organization.oid,
        archivedAt: d.includeArchived ? undefined : null
      },
      include
    });
    if (!instance) throw new ServiceError(notFoundError('instance'));

    return instance;
  }

  async listInstances(d: { project: Project }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.instance.findMany({
            ...opts,
            where: { projectOid: d.project.oid, archivedAt: null },
            include
          })
      )
    );
  }

  async archiveInstance(d: { instance: Instance & { project: Project } }) {
    if (d.instance.archivedAt) return d.instance;

    let instance = await db.instance.update({
      where: { oid: d.instance.oid },
      data: { archivedAt: new Date() },
      include
    });

    await this.fireArchived(instance);

    return instance;
  }

  async markInstanceErasing(d: { instance: Instance }) {
    if (d.instance.erasingAt) return;

    let now = new Date();
    let instance = await db.instance.update({
      where: { oid: d.instance.oid },
      data: { archivedAt: d.instance.archivedAt ?? now, erasingAt: now }
    });

    await this.fireArchived(instance);
  }

  private async fireArchived(instance: Instance) {
    let organization = await db.organization.findUniqueOrThrow({
      where: { oid: instance.organizationOid },
      select: { id: true }
    });

    await Events.fire('scope.instance.changed:after', {
      organizationId: organization.id,
      instanceId: instance.id,
      change: 'archived'
    });
  }

  private assertInstanceChangeable(
    instance: Instance,
    d: { organization: Organization; project: Project }
  ) {
    if (instance.erasingAt) throw scopeErasingError('instance', instance.id);

    if (instance.organizationOid != d.organization.oid) {
      throw new ServiceError(
        conflictError({ message: 'The instance ref belongs to another organization.' })
      );
    }

    if (instance.projectOid != d.project.oid) {
      throw new ServiceError(
        conflictError({ message: 'The instance belongs to another project.' })
      );
    }
  }
}

export let instanceService = Service.create(
  'instanceService',
  () => new InstanceServiceImpl()
).build();
