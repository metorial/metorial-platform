import { conflictError, forbiddenError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import {
  db,
  ID,
  Organization,
  OrganizationInvite,
  OrganizationMemberRole,
  withTransaction
} from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { generatePlainId } from '@metorial/id';
import { accessibleOrganizationWhere } from '@metorial/tenant-access';
import { addDays, differenceInDays } from 'date-fns';
import { sendOrgInviteEmail } from '../email/invite';
import { env } from '../env';

class OrganizationInviteService {
  private async ensureOrganizationInviteActive(organizationInvite: OrganizationInvite) {
    if (organizationInvite.status == 'deleted') {
      throw new ServiceError(
        forbiddenError({
          message: 'Cannot perform this action on a deleted organization invite'
        })
      );
    }
  }

  async createOrganizationInvite(d: {
    input: {
      role: OrganizationMemberRole;
    } & (
      | {
          type: 'email';
          email: string;
          message?: string;
        }
      | {
          type: 'link';
        }
      | {
          type: 'onboarding';
          email: string;
          message?: string;
        }
    );
    organization: Organization;
    auditScope: AuditScope;
  }) {
    return withTransaction(async db => {
      await Fabric.fire('organization.invitation.created:before', d);

      if (d.input.type === 'email') {
        let existingMember = await db.organizationMember.findFirst({
          where: {
            organizationOid: d.organization.oid,
            user: { email: d.input.email }
          }
        });
        if (existingMember) {
          throw new ServiceError(
            forbiddenError({
              message: 'User is already a member of this organization'
            })
          );
        }

        let existingInvite = await db.organizationInvite.findFirst({
          where: {
            organizationOid: d.organization.oid,
            type: 'email',
            status: { in: ['pending', 'rejected'] },
            email: d.input.email,
            expiresAt: {
              gte: addDays(new Date(), 7)
            }
          }
        });

        if (existingInvite) {
          if (Math.abs(differenceInDays(existingInvite.expiresAt, new Date())) < 7) {
            throw new ServiceError(
              conflictError({
                message: 'An invite with this email already exists'
              })
            );
          } else {
            await db.organizationInvite.update({
              where: { oid: existingInvite.oid },
              data: { status: 'deleted', deletedAt: new Date() }
            });
          }
        }
      }

      let invite = await db.organizationInvite.create({
        data: {
          id: await ID.generateId('organizationInvite'),
          status: 'pending',

          type: d.input.type === 'onboarding' ? 'email' : d.input.type,
          action: d.input.type === 'onboarding' ? 'onboarding' : 'invite',
          role: d.input.role,

          key: `mt_${generatePlainId(30)}_${env.service.METORIAL_REGION ?? 'ext'}`,
          expiresAt: addDays(new Date(), 14),

          organizationOid: d.organization.oid,
          invitedByOid: d.auditScope.organizationActorOid!,

          message:
            d.input.type == 'email' || d.input.type == 'onboarding' ? d.input.message : null,
          email: d.input.type == 'email' || d.input.type == 'onboarding' ? d.input.email : null
        },
        include: {
          organization: true,
          invitedBy: true
        }
      });

      if (invite.email) {
        await sendOrgInviteEmail.send({
          data: {
            organization: invite.organization,
            invite: invite,
            actor: invite.invitedBy
          },
          to: [invite.email]
        });
      }

      await Fabric.fire('organization.invitation.created:after', {
        organization: d.organization,
        input: d.input,
        invite,
        auditScope: d.auditScope
      });

      return invite;
    });
  }

  async deleteOrganizationInvite(d: {
    invite: OrganizationInvite;
    organization: Organization;
    auditScope: AuditScope;
  }) {
    await this.ensureOrganizationInviteActive(d.invite);

    return withTransaction(async db => {
      await Fabric.fire('organization.invitation.deleted:before', d);

      let invite = await db.organizationInvite.update({
        where: { oid: d.invite.oid },
        data: {
          status: 'deleted',
          deletedAt: new Date()
        },
        include: {
          organization: true,
          invitedBy: true
        }
      });

      await Fabric.fire('organization.invitation.deleted:after', {
        organization: d.organization,
        invite,
        auditScope: d.auditScope
      });

      return invite;
    });
  }

  async updateOrganizationInvite(d: {
    invite: OrganizationInvite;
    input: {
      role: OrganizationMemberRole;
    };
    organization: Organization;
    auditScope: AuditScope;
  }) {
    await this.ensureOrganizationInviteActive(d.invite);

    return withTransaction(async db => {
      await Fabric.fire('organization.invitation.updated:before', d);

      let invite = await db.organizationInvite.update({
        where: { oid: d.invite.oid },
        data: { role: d.input.role },
        include: {
          organization: true,
          invitedBy: true
        }
      });

      await Fabric.fire('organization.invitation.updated:after', {
        organization: d.organization,
        input: d.input,
        invite,
        previousInvite: d.invite,
        auditScope: d.auditScope
      });

      return invite;
    });
  }

  async ensureOrganizationInviteLink(d: {
    organization: Organization;
    auditScope: AuditScope;
  }) {
    return withTransaction(async db => {
      let recentLink = await db.organizationInvite.findFirst({
        where: {
          organizationOid: d.organization.oid,
          invitedByOid: d.auditScope.organizationActorOid!,
          type: 'link',
          status: 'pending',
          expiresAt: {
            gte: addDays(new Date(), 7)
          }
        },
        include: {
          organization: true,
          invitedBy: true
        }
      });

      if (recentLink) return recentLink;

      return await this.createOrganizationInvite({
        input: {
          role: 'member',
          type: 'link'
        },
        organization: d.organization,
        auditScope: d.auditScope
      });
    });
  }

  async getOrganizationInviteById(d: { organization: Organization; inviteId: string }) {
    let invite = await db.organizationInvite.findFirst({
      where: {
        id: d.inviteId,
        organizationOid: d.organization.oid
      },
      include: {
        organization: true,
        invitedBy: true
      }
    });
    if (!invite) throw new ServiceError(notFoundError('organization_invite', d.inviteId));

    return invite;
  }

  async getOrganizationInviteByKey(d: { key: string }) {
    let invite = await db.organizationInvite.findFirst({
      where: {
        key: d.key,
        status: 'pending',
        expiresAt: { gt: new Date() },
        organization: accessibleOrganizationWhere
      },
      include: {
        organization: true,
        invitedBy: true
      }
    });
    if (!invite) throw new ServiceError(notFoundError('organization_invite', null));

    return invite;
  }

  async listOrganizationInvites(d: { organization: Organization }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.organizationInvite.findMany({
            ...opts,
            where: {
              organizationOid: d.organization.oid,
              status: 'pending',
              type: 'email',
              action: 'invite'
            },
            include: {
              organization: true,
              invitedBy: true
            }
          })
      )
    );
  }
}

export let organizationInviteService = Service.create(
  'organizationInviteService',
  () => new OrganizationInviteService()
).build();
