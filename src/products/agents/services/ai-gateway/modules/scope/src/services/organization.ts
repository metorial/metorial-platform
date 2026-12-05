import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db, snowflake, type Organization } from '@mtsrc/ai-gateway-db';
import { Events } from '@mtsrc/ai-gateway-events';
import { scopeErasingError } from '../lib/errors';
import { retryOnUniqueViolation } from '../lib/retryOnUniqueViolation';

class OrganizationServiceImpl {
  async upsertOrganization(d: { input: { ref: string; name?: string | null } }) {
    return await retryOnUniqueViolation(() => this.upsertOrganizationOnce(d));
  }

  private async upsertOrganizationOnce(d: { input: { ref: string; name?: string | null } }) {
    let existing = await db.organization.findUnique({ where: { ref: d.input.ref } });
    if (existing?.erasingAt) throw scopeErasingError('organization', existing.id);

    let organization = await db.organization.upsert({
      where: { ref: d.input.ref },
      create: {
        oid: snowflake.nextId(),
        id: d.input.ref,
        ref: d.input.ref,
        name: d.input.name
      },
      update: { name: d.input.name, archivedAt: null }
    });

    await Events.fire('scope.organization.changed:after', {
      organizationId: organization.id,
      change: 'upserted'
    });

    return organization;
  }

  async getOrganizationById(d: { organizationId: string; includeArchived?: boolean }) {
    let organization = await db.organization.findFirst({
      where: {
        OR: [{ id: d.organizationId }, { ref: d.organizationId }],
        archivedAt: d.includeArchived ? undefined : null
      }
    });
    if (!organization) throw new ServiceError(notFoundError('organization'));

    return organization;
  }

  async setNebulaTenantId(d: { organization: Organization; nebulaTenantId: string }) {
    return await db.organization.update({
      where: { oid: d.organization.oid },
      data: { nebulaTenantId: d.nebulaTenantId }
    });
  }

  async markOrganizationErasing(d: { organization: Organization }) {
    if (d.organization.erasingAt) return d.organization;

    let now = new Date();
    let organization = await db.organization.update({
      where: { oid: d.organization.oid },
      data: { archivedAt: d.organization.archivedAt ?? now, erasingAt: now }
    });

    await Events.fire('scope.organization.changed:after', {
      organizationId: organization.id,
      change: 'archived'
    });

    return organization;
  }

  async archiveOrganization(d: { organization: Organization }) {
    if (d.organization.archivedAt) return d.organization;

    let organization = await db.organization.update({
      where: { oid: d.organization.oid },
      data: { archivedAt: new Date() }
    });

    await Events.fire('scope.organization.changed:after', {
      organizationId: organization.id,
      change: 'archived'
    });

    return organization;
  }
}

export let organizationService = Service.create(
  'organizationService',
  () => new OrganizationServiceImpl()
).build();
