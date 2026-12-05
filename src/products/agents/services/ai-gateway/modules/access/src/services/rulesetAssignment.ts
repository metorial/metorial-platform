import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db, getId, withTransaction, type Instance, type Ruleset } from '@mtsrc/ai-gateway-db';
import { maxAssignmentsPerSubject } from '@mtsrc/ai-gateway-spec';
import {
  effectiveRulesFor,
  principalInclude,
  rulesetInclude,
  rulesetReaches
} from '../lib/buildPrincipal';
import {
  consumerCacheTag,
  consumerGroupCacheTag,
  getCachedGatewayToken
} from '../lib/tokenCache';
import { consumerService } from './consumer';
import { consumerGroupService } from './consumerGroup';

export type RulesetSubjectInput =
  | { kind: 'consumer_group'; groupRef: string; groupName?: string }
  | { kind: 'consumer'; consumerRef: string }
  | { kind: 'token'; tokenId: string };

export let rulesetAssignmentInclude = {
  ruleset: { select: { id: true, kind: true, name: true, priority: true } },
  consumerGroup: { select: { id: true, ref: true, name: true } },
  consumer: { select: { ref: true, name: true } },
  token: { select: { id: true, name: true } }
} as const;

let maxSubjectsPerCall = 100;

let badRequest = (message: string) => new ServiceError(badRequestError({ message }));

type ResolvedSubject =
  | { kind: 'consumer_group'; oid: bigint; id: string }
  | { kind: 'consumer'; oid: bigint; ref: string }
  | { kind: 'token'; oid: bigint; prefix: string };

let subjectColumn = (subject: ResolvedSubject) =>
  subject.kind == 'consumer_group'
    ? { consumerGroupOid: subject.oid }
    : subject.kind == 'consumer'
      ? { consumerOid: subject.oid }
      : { tokenOid: subject.oid };

class RulesetAssignmentServiceImpl {
  async listAssignments(d: {
    instance: Pick<Instance, 'oid'>;
    ruleset?: Pick<Ruleset, 'oid'>;
    subject?: RulesetSubjectInput;
  }) {
    let subject = d.subject
      ? await this.resolveSubject({ instance: d.instance as Instance, subject: d.subject })
      : null;

    return await db.rulesetAssignment.findMany({
      where: {
        instanceOid: d.instance.oid,
        rulesetOid: d.ruleset?.oid,
        ruleset: { archivedAt: null },
        ...(subject ? subjectColumn(subject) : {})
      },
      orderBy: [{ ruleset: { priority: 'asc' } }, { oid: 'asc' }],
      include: rulesetAssignmentInclude
    });
  }

  async assign(d: {
    instance: Instance;
    ruleset: Ruleset;
    subjects: RulesetSubjectInput[];
    createdByRef?: string;
  }) {
    this.assertAssignable(d.ruleset);
    if (!d.subjects.length) throw badRequest('Provide at least one subject.');
    if (d.subjects.length > maxSubjectsPerCall) {
      throw badRequest(`A single request can assign at most ${maxSubjectsPerCall} subjects.`);
    }

    let subjects = await Promise.all(
      d.subjects.map(subject => this.resolveSubject({ instance: d.instance, subject }))
    );

    await withTransaction(async db => {
      for (let subject of subjects) {
        let existing = await db.rulesetAssignment.findFirst({
          where: { rulesetOid: d.ruleset.oid, ...subjectColumn(subject) }
        });
        if (existing) continue;

        let count = await db.rulesetAssignment.count({
          where: { ...subjectColumn(subject), ruleset: { archivedAt: null } }
        });
        if (count >= maxAssignmentsPerSubject) {
          throw badRequest(
            `A ${subject.kind.replace('_', ' ')} can have at most ${maxAssignmentsPerSubject} rulesets.`
          );
        }

        await db.rulesetAssignment.create({
          data: {
            ...getId('rulesetAssignment'),
            subjectKind: subject.kind,
            rulesetOid: d.ruleset.oid,
            instanceOid: d.instance.oid,
            createdByRef: d.createdByRef,
            ...subjectColumn(subject)
          }
        });
      }
    });

    await this.clearSubjectCaches({ instance: d.instance, subjects });

    return await this.listAssignments({ instance: d.instance, ruleset: d.ruleset });
  }

  async unassign(d: {
    instance: Instance;
    ruleset: Ruleset;
    subjects: RulesetSubjectInput[];
  }) {
    if (!d.subjects.length) throw badRequest('Provide at least one subject.');

    let subjects = await Promise.all(
      d.subjects.map(subject => this.resolveSubject({ instance: d.instance, subject }))
    );

    await db.rulesetAssignment.deleteMany({
      where: { rulesetOid: d.ruleset.oid, OR: subjects.map(subjectColumn) }
    });
    await this.clearSubjectCaches({ instance: d.instance, subjects });

    return await this.listAssignments({ instance: d.instance, ruleset: d.ruleset });
  }

  // Replaces the shared rulesets assigned to one subject, in one go: what the subject's
  // "Rules" picker saves.
  async setSubjectRulesets(d: {
    instance: Instance;
    subject: RulesetSubjectInput;
    rulesetIds: string[];
    createdByRef?: string;
  }) {
    let rulesets = await this.getAssignableRulesets({
      instance: d.instance,
      rulesetIds: d.rulesetIds
    });
    let subject = await this.resolveSubject({ instance: d.instance, subject: d.subject });

    await withTransaction(async db => {
      await db.rulesetAssignment.deleteMany({
        where: {
          ...subjectColumn(subject),
          rulesetOid: { notIn: rulesets.map(ruleset => ruleset.oid) }
        }
      });

      for (let ruleset of rulesets) {
        let existing = await db.rulesetAssignment.findFirst({
          where: { rulesetOid: ruleset.oid, ...subjectColumn(subject) }
        });
        if (existing) continue;

        await db.rulesetAssignment.create({
          data: {
            ...getId('rulesetAssignment'),
            subjectKind: subject.kind,
            rulesetOid: ruleset.oid,
            instanceOid: d.instance.oid,
            createdByRef: d.createdByRef,
            ...subjectColumn(subject)
          }
        });
      }
    });

    await this.clearSubjectCaches({ instance: d.instance, subjects: [subject] });

    return await this.listAssignments({ instance: d.instance, subject: d.subject });
  }

  async getAssignableRulesets(d: { instance: Pick<Instance, 'oid'>; rulesetIds: string[] }) {
    let ids = [...new Set(d.rulesetIds)];
    if (ids.length > maxAssignmentsPerSubject) {
      throw badRequest(`A subject can have at most ${maxAssignmentsPerSubject} rulesets.`);
    }
    if (!ids.length) return [];

    let rulesets = await db.ruleset.findMany({
      where: { instanceOid: d.instance.oid, id: { in: ids }, archivedAt: null }
    });

    let missing = ids.find(id => !rulesets.some(ruleset => ruleset.id == id));
    if (missing) throw new ServiceError(notFoundError('ruleset', missing));
    rulesets.forEach(ruleset => this.assertAssignable(ruleset));

    return rulesets;
  }

  // What a token or consumer ends up with, and where each part comes from: what the "Effective
  // rules" panel shows.
  async effectiveRules(d: {
    instance: Pick<Instance, 'oid' | 'id'>;
    subject:
      | { kind: 'instance' }
      | { kind: 'token'; tokenId: string }
      | { kind: 'consumer'; consumerRef: string };
  }) {
    if (d.subject.kind == 'instance') {
      let globalRuleset = await db.ruleset.findUnique({
        where: { globalInstanceOid: d.instance.oid },
        include: rulesetInclude
      });

      return effectiveRulesFor({
        instanceId: d.instance.id,
        tokenId: 'preview',
        consumerRef: null,
        reaches: rulesetReaches({ globalRuleset })
      });
    }

    if (d.subject.kind == 'token') {
      let token = await db.gatewayToken.findFirst({
        where: { id: d.subject.tokenId, instanceOid: d.instance.oid },
        include: principalInclude
      });
      if (!token) throw new ServiceError(notFoundError('gateway_token', d.subject.tokenId));

      return effectiveRulesFor({
        instanceId: d.instance.id,
        tokenId: token.id,
        consumerRef: token.consumer?.ref ?? null,
        reaches: rulesetReaches({
          globalRuleset: token.instance.rulesets[0] ?? null,
          token,
          consumer: token.consumer
        })
      });
    }

    let consumer = await consumerService.getConsumerByRef({
      instance: d.instance,
      consumerRef: d.subject.consumerRef
    });
    let [withRulesets, globalRuleset] = await Promise.all([
      db.consumer.findUniqueOrThrow({
        where: { oid: consumer.oid },
        include: principalInclude.consumer.include
      }),
      db.ruleset.findUnique({
        where: { globalInstanceOid: d.instance.oid },
        include: rulesetInclude
      })
    ]);

    return effectiveRulesFor({
      instanceId: d.instance.id,
      tokenId: '',
      consumerRef: consumer.ref,
      reaches: rulesetReaches({ globalRuleset, consumer: withRulesets })
    });
  }

  private assertAssignable(ruleset: Pick<Ruleset, 'kind' | 'archivedAt'>) {
    if (ruleset.kind != 'shared' || ruleset.archivedAt) {
      throw badRequest(
        'Only shared rulesets can be assigned. The global rules already apply to everyone.'
      );
    }
  }

  private async resolveSubject(d: {
    instance: Instance;
    subject: RulesetSubjectInput;
  }): Promise<ResolvedSubject> {
    if (d.subject.kind == 'consumer_group') {
      let group = d.subject.groupName
        ? await consumerGroupService.ensureGroup({
            instance: d.instance,
            input: { ref: d.subject.groupRef, name: d.subject.groupName }
          })
        : await consumerGroupService.getGroupByRef({
            instance: d.instance,
            groupRef: d.subject.groupRef
          });

      return { kind: 'consumer_group', oid: group.oid, id: group.id };
    }

    if (d.subject.kind == 'consumer') {
      let consumer = await consumerService.getConsumerByRef({
        instance: d.instance,
        consumerRef: d.subject.consumerRef
      });

      return { kind: 'consumer', oid: consumer.oid, ref: consumer.ref };
    }

    let token = await db.gatewayToken.findFirst({
      where: { id: d.subject.tokenId, instanceOid: d.instance.oid, kind: 'standard' }
    });
    if (!token) throw new ServiceError(notFoundError('gateway_token', d.subject.tokenId));

    return { kind: 'token', oid: token.oid, prefix: token.prefix };
  }

  private async clearSubjectCaches(d: {
    instance: Pick<Instance, 'id'>;
    subjects: ResolvedSubject[];
  }) {
    for (let subject of d.subjects) {
      if (subject.kind == 'consumer_group') {
        await getCachedGatewayToken.clearByTagAndWait(consumerGroupCacheTag(subject.id));
      } else if (subject.kind == 'consumer') {
        await getCachedGatewayToken.clearByTagAndWait(
          consumerCacheTag({ instanceId: d.instance.id, consumerRef: subject.ref })
        );
      } else {
        await getCachedGatewayToken.clearAndWait({ prefix: subject.prefix });
      }
    }
  }
}

export let rulesetAssignmentService = Service.create(
  'rulesetAssignmentService',
  () => new RulesetAssignmentServiceImpl()
).build();
