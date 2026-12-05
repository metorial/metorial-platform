import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  aiGatewayConsumerService,
  aiGatewayModelAccessService,
  type AiGatewayModelAccessRule,
  type ScopedInstance
} from '@metorial/module-ai-gateway';
import {
  aiGatewayModelAccessEvaluationPresenter,
  aiGatewayModelAccessPolicyPresenter,
  aiGatewayModelAccessRuleBatchPresenter,
  aiGatewayModelAccessRuleDeletionPresenter,
  aiGatewayModelAccessRulePresenter,
  aiGatewayModelAccessTargetSearchPresenter
} from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { idFilter } from './_filters';
import { ownerBodyFields, ownerFilterFields, toOwnerFilter, toRulesetOwner } from './_owner';
import {
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';

let targetKinds = ['lab', 'family', 'model', 'provider', 'virtual_model'] as const;
let effects = ['allow', 'block'] as const;

let maxRulesPerRequest = 500;
let maxTargetResults = 100;

let effectValidator = v.enumOf(effects, {
  description: 'Whether matching requests are allowed or blocked.'
});

let defaultValidator = (description: string) =>
  v.optional(v.nullable(v.enumOf(effects, { description })));

let enforcedValidator = v.boolean({
  description:
    'Whether rulesets further down the chain have to follow a `block` rule. Only blocking rules of shared and global rulesets can be enforced.'
});

let noteValidator = v.string({
  description: 'Free-form note explaining the rule, up to 200 characters.',
  modifiers: [v.maxLength(200)]
});

let targetValidator = v.object(
  {
    kind: v.enumOf(targetKinds, {
      description:
        'What the rule matches. `lab`, `family`, `model` and `virtual_model` match the requested model; `provider` matches the upstream provider that serves it.'
    }),
    slug: v.string({
      description:
        'Catalog slug of the lab, model family, model or provider, or the slug of a virtual model.',
      examples: ['anthropic', 'claude-sonnet', 'claude-sonnet-4-5', 'bedrock'],
      modifiers: [v.minLength(1), v.maxLength(200)]
    })
  },
  { description: 'The lab, model family, model, virtual model or provider the rule matches.' }
);

export let aiGatewayModelAccessRuleGroup = aiGatewayInstanceGroup.use(async ctx => {
  let rule = await aiGatewayModelAccessService.getRule({
    instance: ctx.instance,
    ruleId: requireParam(ctx.params, 'ruleId')
  });

  return { rule };
});

let presentRules = async (instance: ScopedInstance, rules: AiGatewayModelAccessRule[]) => {
  let consumers = await aiGatewayConsumerService.findForRefs({
    instance,
    refs: rules.map(rule => rule.consumerRef)
  });

  return (rule: AiGatewayModelAccessRule) => ({
    rule,
    consumer: consumers.get(rule.consumerRef)
  });
};

let presentRule = async (instance: ScopedInstance, rule: AiGatewayModelAccessRule) =>
  aiGatewayModelAccessRulePresenter.present((await presentRules(instance, [rule]))(rule));

export let aiGatewayModelAccessController = Controller.create(
  {
    name: 'AI Gateway Model Access',
    description:
      'Model access decides which models and providers the AI gateway lets requests use. Each ruleset has a policy with defaults for models and providers, and rules that allow or block a lab, model family, model, virtual model or provider. The most specific matching rule decides, and every ruleset that applies to a request has to allow it, unless a closer one overrides it.'
  },
  {
    getPolicy: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/model-access/policy', 'aiGateway.modelAccess.getPolicy'), {
        name: 'Get AI gateway model access policy',
        description:
          'Retrieves the model and provider defaults of one owner. Owners without rules or changed defaults allow everything.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .query('default', v.object(ownerBodyFields))
      .output(aiGatewayModelAccessPolicyPresenter)
      .do(async ctx => {
        let policy = await aiGatewayModelAccessService.getPolicy({
          instance: ctx.instance,
          owner: toRulesetOwner(ctx.query)
        });

        return aiGatewayModelAccessPolicyPresenter.present({ policy });
      }),

    updatePolicy: aiGatewayInstanceGroup
      .patch(
        instancePath('ai-gateway/model-access/policy', 'aiGateway.modelAccess.updatePolicy'),
        {
          name: 'Update AI gateway model access policy',
          description:
            'Updates the model and provider defaults of one owner. Omitted defaults keep their current value. Changes apply to new requests within seconds.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          ...ownerBodyFields,
          model_default: defaultValidator(
            'What happens to models no lab, family or model rule matches. `block` turns the rules into an allow list.'
          ),
          provider_default: defaultValidator(
            'What happens to providers no provider rule matches. `block` turns the rules into an allow list.'
          )
        })
      )
      .output(aiGatewayModelAccessPolicyPresenter)
      .do(async ctx => {
        let policy = await aiGatewayModelAccessService.updatePolicy({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          owner: toRulesetOwner(ctx.body),
          input: {
            modelDefault: ctx.body.model_default,
            providerDefault: ctx.body.provider_default
          }
        });

        return aiGatewayModelAccessPolicyPresenter.present({ policy });
      }),

    listRules: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/model-access/rules', 'aiGateway.modelAccessRules.list'), {
        name: 'List AI gateway model access rules',
        description:
          'Returns a paginated list of model access rules. Without `scope`, `token_id`, `consumer_id` or `ruleset_id`, the rules of every ruleset are returned.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayModelAccessRulePresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            ...ownerFilterFields,
            target_kind: v.optional(
              v.union([v.enumOf(targetKinds), v.array(v.enumOf(targetKinds))]),
              { description: 'Only rules that match one of these kinds of target.' }
            ),
            effect: v.optional(v.union([v.enumOf(effects), v.array(v.enumOf(effects))]), {
              description: 'Only rules with one of these effects.'
            }),
            search: v.optional(
              v.string({
                description: 'Only rules whose target slug or note contains this text.',
                modifiers: [v.maxLength(200)]
              })
            ),
            id: idFilter('Only rules with one of these IDs.')
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayModelAccessService.listRules({
          instance: ctx.instance,
          owner: toOwnerFilter(ctx.query),
          targetKinds: normalizeArrayParam(ctx.query.target_kind),
          effects: normalizeArrayParam(ctx.query.effect),
          search: ctx.query.search,
          ids: normalizeArrayParam(ctx.query.id)
        });
        let list = await paginator.run(ctx.query);
        let present = await presentRules(ctx.instance, list.items);

        return Paginator.present(list, rule =>
          aiGatewayModelAccessRulePresenter.present(present(rule))
        );
      }),

    getRule: aiGatewayModelAccessRuleGroup
      .get(
        instancePath(
          'ai-gateway/model-access/rules/:ruleId',
          'aiGateway.modelAccessRules.get'
        ),
        {
          name: 'Get AI gateway model access rule',
          description: 'Retrieves a model access rule.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayModelAccessRulePresenter)
      .do(async ctx => await presentRule(ctx.instance, ctx.rule)),

    setRules: aiGatewayInstanceGroup
      .post(
        instancePath('ai-gateway/model-access/rules', 'aiGateway.modelAccessRules.create'),
        {
          name: 'Set AI gateway model access rules',
          description:
            'Creates up to 500 rules for one owner at once. A target that already has a rule for the owner gets its effect and note replaced, so sending the same list twice changes nothing. Targets must exist in the model catalog.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          ...ownerBodyFields,
          rules: v.array(
            v.object({
              target: targetValidator,
              effect: effectValidator,
              enforced: v.optional(enforcedValidator),
              note: v.optional(v.nullable(noteValidator))
            }),
            {
              description: 'Rules to set, at most 500.',
              modifiers: [v.minLength(1), v.maxLength(maxRulesPerRequest)]
            }
          )
        })
      )
      .output(aiGatewayModelAccessRuleBatchPresenter)
      .do(async ctx => {
        let batch = await aiGatewayModelAccessService.setRules({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          member: ctx.member ?? undefined,
          owner: toRulesetOwner(ctx.body),
          rules: ctx.body.rules
        });

        let consumers = await aiGatewayConsumerService.findForRefs({
          instance: ctx.instance,
          refs: batch.rules.map(rule => rule.consumerRef)
        });

        return aiGatewayModelAccessRuleBatchPresenter.present({
          batch,
          consumer: consumers.get(batch.rules[0]?.consumerRef ?? null)
        });
      }),

    updateRule: aiGatewayModelAccessRuleGroup
      .patch(
        instancePath(
          'ai-gateway/model-access/rules/:ruleId',
          'aiGateway.modelAccessRules.update'
        ),
        {
          name: 'Update AI gateway model access rule',
          description:
            'Updates a rule’s effect, enforcement or note. Omitted fields keep their current value. The owner and target cannot be changed.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          effect: v.optional(effectValidator),
          enforced: v.optional(enforcedValidator),
          note: v.optional(
            v.nullable(noteValidator, { description: 'Note. Pass `null` to remove it.' })
          )
        })
      )
      .output(aiGatewayModelAccessRulePresenter)
      .do(async ctx => {
        let rule = await aiGatewayModelAccessService.updateRule({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          rule: ctx.rule,
          input: {
            effect: ctx.body.effect,
            enforced: ctx.body.enforced,
            note: ctx.body.note
          }
        });

        return await presentRule(ctx.instance, rule);
      }),

    deleteRule: aiGatewayModelAccessRuleGroup
      .delete(
        instancePath(
          'ai-gateway/model-access/rules/:ruleId',
          'aiGateway.modelAccessRules.delete'
        ),
        {
          name: 'Delete AI gateway model access rule',
          description:
            'Permanently deletes a rule. Requests it matched fall back to a less specific rule or the owner’s default.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewayModelAccessRulePresenter)
      .do(async ctx => {
        let [rule] = await aiGatewayModelAccessService.deleteRules({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          ruleIds: [ctx.rule.id]
        });

        return await presentRule(ctx.instance, rule!);
      }),

    deleteRules: aiGatewayInstanceGroup
      .post(
        instancePath(
          'ai-gateway/model-access/rules/delete',
          'aiGateway.modelAccessRules.deleteMany'
        ),
        {
          name: 'Delete AI gateway model access rules',
          description:
            'Permanently deletes up to 500 rules at once. Fails without deleting anything when one of the IDs does not exist.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          rule_ids: v.array(v.string(), {
            description: 'IDs of the rules to delete, at most 500.',
            modifiers: [v.minLength(1), v.maxLength(maxRulesPerRequest)]
          })
        })
      )
      .output(aiGatewayModelAccessRuleDeletionPresenter)
      .do(async ctx => {
        let rules = await aiGatewayModelAccessService.deleteRules({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          ruleIds: ctx.body.rule_ids
        });
        let present = await presentRules(ctx.instance, rules);

        return aiGatewayModelAccessRuleDeletionPresenter.present({
          rules: rules.map(present)
        });
      }),

    searchTargets: aiGatewayInstanceGroup
      .get(
        instancePath('ai-gateway/model-access/targets', 'aiGateway.modelAccess.searchTargets'),
        {
          name: 'Search AI gateway model access targets',
          description:
            'Searches the model catalog for labs, model families, models and providers that rules can target.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .query(
        'default',
        v.object({
          query: v.optional(
            v.string({
              description: 'Only targets whose slug or name contains this text.',
              modifiers: [v.maxLength(200)]
            })
          ),
          kind: v.optional(v.union([v.enumOf(targetKinds), v.array(v.enumOf(targetKinds))]), {
            description: 'Only targets of one of these kinds.'
          }),
          limit: v.optional(
            v.number({
              description: `Most targets to return per kind, up to ${maxTargetResults}. Defaults to 20.`,
              modifiers: [v.integer(), v.positive()]
            })
          )
        })
      )
      .output(aiGatewayModelAccessTargetSearchPresenter)
      .do(async ctx => {
        let targets = await aiGatewayModelAccessService.searchTargets({
          instance: ctx.instance,
          query: ctx.query.query,
          kinds: normalizeArrayParam(ctx.query.kind),
          limit: ctx.query.limit && Math.min(Number(ctx.query.limit), maxTargetResults)
        });

        return aiGatewayModelAccessTargetSearchPresenter.present({ targets });
      }),

    evaluate: aiGatewayInstanceGroup
      .get(
        instancePath('ai-gateway/model-access/evaluate', 'aiGateway.modelAccess.evaluate'),
        {
          name: 'Evaluate AI gateway model access',
          description:
            'Shows whether a token may use a model, how each policy decided, and which of the model’s providers it may reach. Nothing is sent to a provider.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .query(
        'default',
        v.object({
          token_id: v.string({ description: 'Token to evaluate.' }),
          model: v.string({
            description: 'Model name as a request would send it.',
            examples: ['anthropic/claude-sonnet-4.5'],
            modifiers: [v.minLength(1), v.maxLength(200)]
          })
        })
      )
      .output(aiGatewayModelAccessEvaluationPresenter)
      .do(async ctx => {
        let evaluation = await aiGatewayModelAccessService.evaluate({
          instance: ctx.instance,
          tokenId: ctx.query.token_id,
          model: ctx.query.model
        });

        return aiGatewayModelAccessEvaluationPresenter.present({ evaluation });
      })
  }
);
