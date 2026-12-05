import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { modelAccessService } from '@mtsrc/ai-gateway-module-access';
import {
  maxModelAccessRulesPerBatch,
  modelAccessDefaultSchema,
  modelAccessEffects,
  modelAccessEffectSchema,
  modelAccessNoteSchema,
  modelAccessRuleInputSchema,
  modelAccessTargetKinds
} from '@mtsrc/ai-gateway-spec';
import {
  modelAccessEvaluationPresenter,
  modelAccessPolicyPresenter,
  modelAccessRulePresenter,
  modelAccessTargetPresenter
} from '../presenters/modelAccess';
import { app, instanceApp } from './_app';
import { rulesetOwnerInput } from './_owner';

let idList = v.optional(
  v.array(v.string({ modifiers: [v.minLength(1)] }), { modifiers: [v.maxLength(200)] })
);

let ownerInput = rulesetOwnerInput;

export let modelAccessController = app.controller({
  getPolicy: instanceApp
    .handler()
    .input(v.object({ organizationId: v.string(), instanceId: v.string(), owner: ownerInput }))
    .do(async ctx =>
      modelAccessPolicyPresenter(
        await modelAccessService.getPolicy({ instance: ctx.instance, owner: ctx.input.owner })
      )
    ),

  updatePolicy: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        owner: ownerInput,
        modelDefault: v.optional(v.nullable(modelAccessDefaultSchema)),
        providerDefault: v.optional(v.nullable(modelAccessDefaultSchema))
      })
    )
    .do(async ctx =>
      modelAccessPolicyPresenter(
        await modelAccessService.updatePolicy({
          instance: ctx.instance,
          owner: ctx.input.owner,
          input: {
            modelDefault: ctx.input.modelDefault,
            providerDefault: ctx.input.providerDefault
          }
        })
      )
    ),

  listRules: instanceApp
    .handler()
    .input(
      Paginator.validate(
        v.object({
          organizationId: v.string(),
          instanceId: v.string(),
          owner: v.optional(ownerInput),
          targetKinds: v.optional(v.array(v.enumOf(modelAccessTargetKinds))),
          effects: v.optional(v.array(v.enumOf(modelAccessEffects))),
          search: v.optional(v.string({ modifiers: [v.maxLength(200)] })),
          ids: idList
        })
      )
    )
    .do(async ctx => {
      let paginator = await modelAccessService.listRules({
        instance: ctx.instance,
        owner: ctx.input.owner,
        targetKinds: ctx.input.targetKinds,
        effects: ctx.input.effects,
        search: ctx.input.search,
        ids: ctx.input.ids
      });
      let list = await paginator.run(ctx.input);

      return Paginator.presentLight(list, modelAccessRulePresenter);
    }),

  getRule: instanceApp
    .handler()
    .input(
      v.object({ organizationId: v.string(), instanceId: v.string(), ruleId: v.string() })
    )
    .do(async ctx =>
      modelAccessRulePresenter(
        await modelAccessService.getRuleById({
          instance: ctx.instance,
          ruleId: ctx.input.ruleId
        })
      )
    ),

  setRules: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        owner: ownerInput,
        rules: v.array(modelAccessRuleInputSchema, {
          modifiers: [v.minLength(1), v.maxLength(maxModelAccessRulesPerBatch)]
        }),
        createdByRef: v.optional(v.string())
      })
    )
    .do(async ctx => {
      let result = await modelAccessService.setRules({
        instance: ctx.instance,
        owner: ctx.input.owner,
        inputs: ctx.input.rules,
        createdByRef: ctx.input.createdByRef
      });

      return {
        object: 'ai_gateway#model_access_rule_batch',
        rules: result.rules.map(entry => ({
          ...modelAccessRulePresenter(entry.rule),
          previous: entry.previous && {
            effect: entry.previous.effect,
            enforced: entry.previous.enforced,
            note: entry.previous.note
          }
        }))
      };
    }),

  updateRule: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        ruleId: v.string(),
        effect: v.optional(modelAccessEffectSchema),
        enforced: v.optional(v.boolean()),
        note: v.optional(v.nullable(modelAccessNoteSchema))
      })
    )
    .do(async ctx => {
      let rule = await modelAccessService.getRuleById({
        instance: ctx.instance,
        ruleId: ctx.input.ruleId
      });

      return modelAccessRulePresenter(
        await modelAccessService.updateRule({
          instance: ctx.instance,
          rule,
          input: {
            effect: ctx.input.effect,
            enforced: ctx.input.enforced,
            note: ctx.input.note
          }
        })
      );
    }),

  deleteRules: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        ruleIds: v.array(v.string({ modifiers: [v.minLength(1)] }), {
          modifiers: [v.minLength(1), v.maxLength(maxModelAccessRulesPerBatch)]
        })
      })
    )
    .do(async ctx => {
      let rules = await modelAccessService.deleteRules({
        instance: ctx.instance,
        ruleIds: ctx.input.ruleIds
      });

      return rules.map(modelAccessRulePresenter);
    }),

  searchTargets: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        query: v.optional(v.string({ modifiers: [v.maxLength(200)] })),
        kinds: v.optional(v.array(v.enumOf(modelAccessTargetKinds))),
        limit: v.optional(v.number({ modifiers: [v.integer(), v.positive()] }))
      })
    )
    .do(async ctx =>
      (
        await modelAccessService.searchTargets({
          instance: ctx.instance,
          query: ctx.input.query,
          kinds: ctx.input.kinds,
          limit: ctx.input.limit
        })
      ).map(modelAccessTargetPresenter)
    ),

  evaluate: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        tokenId: v.string(),
        model: v.string({ modifiers: [v.minLength(1), v.maxLength(200)] })
      })
    )
    .do(async ctx =>
      modelAccessEvaluationPresenter(
        await modelAccessService.evaluateForToken({
          instance: ctx.instance,
          tokenId: ctx.input.tokenId,
          model: ctx.input.model
        })
      )
    )
});
