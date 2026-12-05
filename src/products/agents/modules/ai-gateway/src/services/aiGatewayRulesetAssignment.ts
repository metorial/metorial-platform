import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { OrganizationMember } from '@metorial/db';
import { db } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { toAuditRulesetAssignment } from '../lib/audit';
import type { AiGatewayRuleset, AiGatewayRulesetAssignment } from '../lib/client';
import { isMirrorableGroup, listGroupMembers } from '../lib/consumerGroup';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayTenantService } from './aiGatewayTenant';
import { aiGatewayTokenService } from './aiGatewayToken';

export type AiGatewayRulesetSubjectInput =
  | { kind: 'consumer_group'; groupId: string }
  | { kind: 'consumer'; consumerId: string }
  | { kind: 'token'; tokenId: string };

export type AiGatewayEffectiveRulesSubject =
  | { kind: 'instance' }
  | { kind: 'token'; tokenId: string }
  | { kind: 'consumer'; consumerId: string };

class AiGatewayRulesetAssignmentServiceImpl {
  async list(d: {
    instance: ScopedInstance;
    ruleset?: AiGatewayRuleset;
    subject?: AiGatewayRulesetSubjectInput;
  }) {
    let subject = d.subject && (await this.resolveSubject(d as any, d.subject));
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.rulesetAssignment.list({
      ...scope,
      rulesetId: d.ruleset?.id,
      subject
    });
  }

  async assign(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    member?: OrganizationMember;
    ruleset: AiGatewayRuleset;
    subjects: AiGatewayRulesetSubjectInput[];
  }) {
    let subjects = await this.resolveSubjects(d);
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let assignments = await gateway.rulesetAssignment.assign({
      ...scope,
      rulesetId: d.ruleset.id,
      subjects,
      createdByRef: d.member?.id
    });

    await this.fire('created', d, assignments);

    return assignments;
  }

  async unassign(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    ruleset: AiGatewayRuleset;
    subjects: AiGatewayRulesetSubjectInput[];
  }) {
    let subjects = await this.resolveSubjects(d);
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let assignments = await gateway.rulesetAssignment.unassign({
      ...scope,
      rulesetId: d.ruleset.id,
      subjects
    });

    await this.fire('deleted', d, assignments);

    return assignments;
  }

  async setForSubject(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    member?: OrganizationMember;
    subject: AiGatewayRulesetSubjectInput;
    rulesetIds: string[];
  }) {
    let subject = await this.resolveSubject(d, d.subject);
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let previous = await gateway.rulesetAssignment.list({ ...scope, subject });
    let assignments = await gateway.rulesetAssignment.setForSubject({
      ...scope,
      subject,
      rulesetIds: d.rulesetIds,
      createdByRef: d.member?.id
    });

    let kept = new Set(assignments.map(assignment => assignment.ruleset.id));
    let current = new Set(previous.map(assignment => assignment.ruleset.id));

    await this.fire(
      'created',
      d,
      assignments.filter(assignment => !current.has(assignment.ruleset.id))
    );
    await this.fire(
      'deleted',
      d,
      previous.filter(assignment => !kept.has(assignment.ruleset.id))
    );

    return assignments;
  }

  async effective(d: { instance: ScopedInstance; subject: AiGatewayEffectiveRulesSubject }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    if (d.subject.kind == 'instance') {
      return await gateway.rulesetAssignment.effective({ ...scope, subject: d.subject });
    }

    if (d.subject.kind == 'token') {
      let token = await aiGatewayTokenService.get({
        instance: d.instance,
        gatewayTokenId: d.subject.tokenId
      });

      return await gateway.rulesetAssignment.effective({
        ...scope,
        subject: { kind: 'token', tokenId: token.id }
      });
    }

    let consumer = await aiGatewayConsumerService.ensure({
      instance: d.instance,
      consumerId: d.subject.consumerId
    });

    return await gateway.rulesetAssignment.effective({
      ...scope,
      subject: { kind: 'consumer', consumerRef: consumer.id }
    });
  }

  private async fire(
    action: 'created' | 'deleted',
    d: { instance: ScopedInstance; auditScope: AuditScope },
    assignments: AiGatewayRulesetAssignment[]
  ) {
    for (let assignment of assignments) {
      await Fabric.fire(`ai_gateway.ruleset_assignment.${action}:after`, {
        auditScope: d.auditScope,
        instance: d.instance,
        assignment: toAuditRulesetAssignment(assignment)
      });
    }
  }

  private async resolveSubjects(d: {
    instance: ScopedInstance;
    subjects: AiGatewayRulesetSubjectInput[];
  }) {
    let resolved = [];

    for (let subject of d.subjects) {
      resolved.push(await this.resolveSubject(d, subject));
    }

    return resolved;
  }

  // A person picked in the UI arrives as their personal group; the gateway assigns them as a consumer.
  private async resolveSubject(
    d: { instance: ScopedInstance },
    subject: AiGatewayRulesetSubjectInput
  ) {
    if (subject.kind == 'token') {
      let token = await aiGatewayTokenService.get({
        instance: d.instance,
        gatewayTokenId: subject.tokenId
      });

      return { kind: 'token' as const, tokenId: token.id };
    }

    if (subject.kind == 'consumer') {
      let consumer = await aiGatewayConsumerService.ensure({
        instance: d.instance,
        consumerId: subject.consumerId
      });

      return { kind: 'consumer' as const, consumerRef: consumer.id };
    }

    let group = await db.consumerGroup.findFirst({
      where: {
        id: subject.groupId,
        status: 'active',
        surface: { instanceOid: d.instance.oid }
      },
      include: { surface: true, personalOwner: true }
    });
    if (!group) throw new ServiceError(notFoundError('consumer_group', subject.groupId));

    if (group.personalOwner) {
      let instanceConsumer = await db.instanceConsumer.findUnique({
        where: {
          instanceOid_consumerOid: {
            instanceOid: d.instance.oid,
            consumerOid: group.personalOwner.consumerOid
          }
        }
      });
      if (!instanceConsumer) throw new ServiceError(notFoundError('consumer', group.id));

      let consumer = await aiGatewayConsumerService.ensure({
        instance: d.instance,
        consumerId: instanceConsumer.id
      });

      return { kind: 'consumer' as const, consumerRef: consumer.id };
    }

    if (!isMirrorableGroup(group)) {
      throw new ServiceError(
        badRequestError({
          message:
            'Rules cannot be assigned to the everyone group. Use the global rules instead.'
        })
      );
    }

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    await gateway.consumerGroup.sync({
      ...scope,
      ref: group.id,
      name: group.name,
      ssoManaged: group.ssoGroupIds.length > 0,
      members: await listGroupMembers(group)
    });

    return { kind: 'consumer_group' as const, groupRef: group.id, groupName: group.name };
  }
}

export let aiGatewayRulesetAssignmentService = Service.create(
  'aiGatewayRulesetAssignmentService',
  () => new AiGatewayRulesetAssignmentServiceImpl()
).build();
