import { Paginator } from '@lowerdeck/pagination';
import { v, type ValidationType } from '@lowerdeck/validation';
import {
  consumerGroupService,
  rulesetAssignmentService,
  rulesetService
} from '@mtsrc/ai-gateway-module-access';
import {
  maxAssignmentsPerSubject,
  rulesetConfigSchema,
  rulesetConfigUpdateSchema,
  rulesetDescriptionSchema,
  rulesetNameSchema
} from '@mtsrc/ai-gateway-spec';
import { consumerGroupPresenter } from '../presenters/consumerGroup';
import {
  effectiveRulesPresenter,
  rulesetAssignmentPresenter,
  rulesetPresenter
} from '../presenters/ruleset';
import { app, instanceApp } from './_app';
import { idList } from './_filters';
import { rulesetOwnerInput, rulesetSubjectInput } from './_owner';

let ref = v.string({ modifiers: [v.minLength(1)] });

let groupMember = v.object({
  ref,
  parentRef: ref,
  name: v.string(),
  email: v.string()
});

let subjects = v.array(rulesetSubjectInput, { modifiers: [v.minLength(1), v.maxLength(100)] });

let scoped = <T extends Record<string, ValidationType<any>>>(fields: T) =>
  v.object({ organizationId: v.string(), instanceId: v.string(), ...fields });

export let rulesetController = app.controller({
  list: instanceApp
    .handler()
    .input(
      Paginator.validate(
        scoped({
          ids: idList,
          search: v.optional(v.string({ modifiers: [v.maxLength(200)] }))
        })
      )
    )
    .do(async ctx => {
      let paginator = await rulesetService.listRulesets({
        instance: ctx.instance,
        ids: ctx.input.ids,
        search: ctx.input.search
      });

      return Paginator.presentLight(await paginator.run(ctx.input), rulesetPresenter);
    }),

  get: instanceApp
    .handler()
    .input(scoped({ owner: rulesetOwnerInput }))
    .do(async ctx => {
      let owner = await rulesetService.resolveOwner({
        instance: ctx.instance,
        owner: ctx.input.owner
      });
      if (!owner) return null;

      return rulesetPresenter(
        await rulesetService.getRulesetById({ instance: ctx.instance, rulesetId: owner.id })
      );
    }),

  create: instanceApp
    .handler()
    .input(
      scoped({
        name: rulesetNameSchema,
        description: v.optional(v.nullable(rulesetDescriptionSchema)),
        config: v.optional(rulesetConfigSchema),
        createdByRef: v.optional(v.string())
      })
    )
    .do(async ctx =>
      rulesetPresenter(
        await rulesetService.createRuleset({
          instance: ctx.instance,
          input: {
            name: ctx.input.name,
            description: ctx.input.description,
            config: ctx.input.config
          },
          createdByRef: ctx.input.createdByRef
        })
      )
    ),

  update: instanceApp
    .handler()
    .input(
      scoped({
        owner: rulesetOwnerInput,
        name: v.optional(rulesetNameSchema),
        description: v.optional(v.nullable(rulesetDescriptionSchema)),
        config: v.optional(rulesetConfigUpdateSchema)
      })
    )
    .do(async ctx => {
      let ruleset = await rulesetService.resolveOwner({
        instance: ctx.instance,
        owner: ctx.input.owner,
        ensure: true
      });

      return rulesetPresenter(
        await rulesetService.updateRuleset({
          instance: ctx.instance,
          ruleset,
          input: {
            name: ctx.input.name,
            description: ctx.input.description,
            config: ctx.input.config
          }
        })
      );
    }),

  archive: instanceApp
    .handler()
    .input(scoped({ rulesetId: ref }))
    .do(async ctx => {
      let ruleset = await rulesetService.getRulesetById({
        instance: ctx.instance,
        rulesetId: ctx.input.rulesetId
      });

      return rulesetPresenter(
        await rulesetService.archiveRuleset({ instance: ctx.instance, ruleset })
      );
    }),

  reorder: instanceApp
    .handler()
    .input(
      scoped({
        rulesetId: ref,
        beforeRulesetId: v.optional(ref),
        afterRulesetId: v.optional(ref)
      })
    )
    .do(async ctx => {
      let ruleset = await rulesetService.getRulesetById({
        instance: ctx.instance,
        rulesetId: ctx.input.rulesetId
      });

      return rulesetPresenter(
        await rulesetService.reorderRuleset({
          instance: ctx.instance,
          ruleset,
          beforeRulesetId: ctx.input.beforeRulesetId,
          afterRulesetId: ctx.input.afterRulesetId
        })
      );
    })
});

export let rulesetAssignmentController = app.controller({
  list: instanceApp
    .handler()
    .input(scoped({ rulesetId: v.optional(ref), subject: v.optional(rulesetSubjectInput) }))
    .do(async ctx => {
      let ruleset = ctx.input.rulesetId
        ? await rulesetService.getRulesetById({
            instance: ctx.instance,
            rulesetId: ctx.input.rulesetId
          })
        : undefined;

      let assignments = await rulesetAssignmentService.listAssignments({
        instance: ctx.instance,
        ruleset,
        subject: ctx.input.subject
      });

      return assignments.map(rulesetAssignmentPresenter);
    }),

  assign: instanceApp
    .handler()
    .input(scoped({ rulesetId: ref, subjects, createdByRef: v.optional(v.string()) }))
    .do(async ctx => {
      let ruleset = await rulesetService.getRulesetById({
        instance: ctx.instance,
        rulesetId: ctx.input.rulesetId
      });

      let assignments = await rulesetAssignmentService.assign({
        instance: ctx.instance,
        ruleset,
        subjects: ctx.input.subjects,
        createdByRef: ctx.input.createdByRef
      });

      return assignments.map(rulesetAssignmentPresenter);
    }),

  unassign: instanceApp
    .handler()
    .input(scoped({ rulesetId: ref, subjects }))
    .do(async ctx => {
      let ruleset = await rulesetService.getRulesetById({
        instance: ctx.instance,
        rulesetId: ctx.input.rulesetId
      });

      let assignments = await rulesetAssignmentService.unassign({
        instance: ctx.instance,
        ruleset,
        subjects: ctx.input.subjects
      });

      return assignments.map(rulesetAssignmentPresenter);
    }),

  setForSubject: instanceApp
    .handler()
    .input(
      scoped({
        subject: rulesetSubjectInput,
        rulesetIds: v.array(ref, { modifiers: [v.maxLength(maxAssignmentsPerSubject)] }),
        createdByRef: v.optional(v.string())
      })
    )
    .do(async ctx => {
      let assignments = await rulesetAssignmentService.setSubjectRulesets({
        instance: ctx.instance,
        subject: ctx.input.subject,
        rulesetIds: ctx.input.rulesetIds,
        createdByRef: ctx.input.createdByRef
      });

      return assignments.map(rulesetAssignmentPresenter);
    }),

  effective: instanceApp
    .handler()
    .input(
      scoped({
        subject: v.union([
          v.object({ kind: v.literal('instance') }),
          v.object({ kind: v.literal('token'), tokenId: ref }),
          v.object({ kind: v.literal('consumer'), consumerRef: ref })
        ])
      })
    )
    .do(async ctx =>
      effectiveRulesPresenter(
        await rulesetAssignmentService.effectiveRules({
          instance: ctx.instance,
          subject: ctx.input.subject
        })
      )
    )
});

export let consumerGroupController = app.controller({
  listAll: app
    .handler()
    .input(
      v.object({
        cursor: v.optional(v.string()),
        limit: v.optional(
          v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(500)] })
        )
      })
    )
    .do(async ctx => {
      let page = await consumerGroupService.listAllGroups({
        cursor: ctx.input.cursor,
        limit: ctx.input.limit
      });

      return {
        items: page.items.map(group => ({
          ref: group.ref,
          organizationRef: group.instance.organization.ref,
          instanceRef: group.instance.ref
        })),
        nextCursor: page.nextCursor
      };
    }),

  list: instanceApp
    .handler()
    .input(scoped({ refs: idList }))
    .do(async ctx =>
      (
        await consumerGroupService.listGroups({ instance: ctx.instance, refs: ctx.input.refs })
      ).map(consumerGroupPresenter)
    ),

  sync: instanceApp
    .handler()
    .input(
      scoped({
        ref,
        name: v.string({ modifiers: [v.minLength(1), v.maxLength(200)] }),
        ssoManaged: v.optional(v.boolean()),
        members: v.array(groupMember, { modifiers: [v.maxLength(10_000)] })
      })
    )
    .do(async ctx =>
      consumerGroupPresenter(
        await consumerGroupService.syncMembers({
          instance: ctx.instance,
          input: {
            ref: ctx.input.ref,
            name: ctx.input.name,
            ssoManaged: ctx.input.ssoManaged,
            members: ctx.input.members
          }
        })
      )
    ),

  setConsumerMemberships: instanceApp
    .handler()
    .input(
      scoped({
        consumer: groupMember,
        groupRefs: v.array(ref, { modifiers: [v.maxLength(1000)] })
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#consumer_group_memberships',
      ...(await consumerGroupService.setConsumerMemberships({
        instance: ctx.instance,
        consumer: ctx.input.consumer,
        groupRefs: ctx.input.groupRefs
      }))
    })),

  delete: instanceApp
    .handler()
    .input(scoped({ ref }))
    .do(async ctx => {
      let group = await consumerGroupService.deleteGroup({
        instance: ctx.instance,
        groupRef: ctx.input.ref
      });

      return { object: 'ai_gateway#consumer_group_deleted', deleted: !!group };
    })
});
