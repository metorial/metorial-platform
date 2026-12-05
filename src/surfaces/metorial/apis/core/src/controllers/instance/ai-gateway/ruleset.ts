import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  aiGatewayRulesetAssignmentService,
  aiGatewayRulesetService
} from '@metorial/module-ai-gateway';
import {
  aiGatewayEffectiveRulesPresenter,
  aiGatewayRulesetAssignmentPresenter,
  aiGatewayRulesetPresenter
} from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { idFilter } from './_filters';
import {
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';
import { toRulesetOwner } from './_owner';
import {
  rulesetConfigUpdateValidator,
  rulesetConfigValidator,
  toRulesetConfig
} from './_validators';

let staticList = <T>(items: T[]) => ({
  items,
  pagination: { hasNextPage: false, hasPreviousPage: false }
});

let subjectKinds = ['consumer_group', 'consumer', 'token'] as const;

let maxSubjectsPerRequest = 100;
let maxRulesetsPerSubject = 50;

let nameValidator = v.string({
  description: 'Display name of the ruleset.',
  modifiers: [v.minLength(1), v.maxLength(100)]
});

let descriptionValidator = v.string({
  description: 'What the ruleset is for, up to 500 characters.',
  modifiers: [v.maxLength(500)]
});

let subjectKindValidator = v.enumOf(subjectKinds, {
  description:
    'What the ruleset is assigned to: a consumer group, a single consumer, or a single token. Assigning to a person assigns to their consumer.'
});

let subjectValidator = v.object({
  kind: subjectKindValidator,
  id: v.string({ description: 'ID of the consumer group, consumer or token.' })
});

let toSubject = (subject: { kind: (typeof subjectKinds)[number]; id: string }) =>
  subject.kind == 'consumer_group'
    ? ({ kind: 'consumer_group', groupId: subject.id } as const)
    : subject.kind == 'consumer'
      ? ({ kind: 'consumer', consumerId: subject.id } as const)
      : ({ kind: 'token', tokenId: subject.id } as const);

export let aiGatewayRulesetGroup = aiGatewayInstanceGroup.use(async ctx => {
  let ruleset = await aiGatewayRulesetService.get({
    instance: ctx.instance,
    rulesetId: requireParam(ctx.params, 'rulesetId')
  });

  return { ruleset };
});

export let aiGatewayRulesetController = Controller.create(
  {
    name: 'AI Gateway Rulesets',
    description:
      'A ruleset bundles guardrails, caching, data handling, limits and model access. Shared rulesets are assigned to consumers, consumer groups and tokens. When a request is made, the rules of the token, its consumer, their groups and the global ruleset are combined, with rules closer to the token winning unless a ruleset enforces them.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/rulesets', 'aiGateway.rulesets.list'), {
        name: 'List AI gateway rulesets',
        description:
          'Returns a paginated list of shared rulesets in priority order, with the global ruleset first if it exists. The custom rules of tokens and consumers are listed with the custom rules endpoints.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayRulesetPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            id: idFilter('Only rulesets with one of these IDs.'),
            search: v.optional(
              v.string({
                description: 'Only rulesets whose name contains this text.',
                modifiers: [v.maxLength(200)]
              })
            )
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayRulesetService.list({
          instance: ctx.instance,
          ids: normalizeArrayParam(ctx.query.id),
          search: ctx.query.search
        });
        let list = await paginator.run(ctx.query);

        return Paginator.present(list, ruleset =>
          aiGatewayRulesetPresenter.present({ ruleset })
        );
      }),

    get: aiGatewayRulesetGroup
      .get(instancePath('ai-gateway/rulesets/:rulesetId', 'aiGateway.rulesets.get'), {
        name: 'Get AI gateway ruleset',
        description:
          'Retrieves a ruleset with its rules and the number of limits and assignments.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayRulesetPresenter)
      .do(async ctx => aiGatewayRulesetPresenter.present({ ruleset: ctx.ruleset })),

    create: aiGatewayInstanceGroup
      .post(instancePath('ai-gateway/rulesets', 'aiGateway.rulesets.create'), {
        name: 'Create AI gateway ruleset',
        description:
          'Creates a shared ruleset. It does nothing until you assign it to consumers, groups or tokens. Add limits and model access rules with their endpoints, using the ruleset ID.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          name: nameValidator,
          description: v.optional(v.nullable(descriptionValidator)),
          config: v.optional(rulesetConfigValidator)
        })
      )
      .output(aiGatewayRulesetPresenter)
      .do(async ctx => {
        let ruleset = await aiGatewayRulesetService.create({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          member: ctx.member ?? undefined,
          input: {
            name: ctx.body.name,
            description: ctx.body.description,
            config: toRulesetConfig(ctx.body.config) as any
          }
        });

        return aiGatewayRulesetPresenter.present({ ruleset });
      }),

    update: aiGatewayRulesetGroup
      .patch(instancePath('ai-gateway/rulesets/:rulesetId', 'aiGateway.rulesets.update'), {
        name: 'Update AI gateway ruleset',
        description:
          'Updates the name, description or rules of a ruleset. Each section of `config` you send replaces that section. Changes apply to new requests within seconds.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          name: v.optional(nameValidator),
          description: v.optional(
            v.nullable(descriptionValidator, {
              description: 'Description. Pass `null` to remove it.'
            })
          ),
          config: v.optional(rulesetConfigUpdateValidator)
        })
      )
      .output(aiGatewayRulesetPresenter)
      .do(async ctx => {
        let ruleset = await aiGatewayRulesetService.update({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          owner: { scope: 'ruleset', rulesetId: ctx.ruleset.id },
          input: {
            name: ctx.body.name,
            description: ctx.body.description,
            config: toRulesetConfig(ctx.body.config) as any
          }
        });

        return aiGatewayRulesetPresenter.present({ ruleset });
      }),

    delete: aiGatewayRulesetGroup
      .delete(instancePath('ai-gateway/rulesets/:rulesetId', 'aiGateway.rulesets.delete'), {
        name: 'Delete AI gateway ruleset',
        description:
          'Deletes a ruleset together with its limits, model access rules and assignments. Requests that relied on it fall back to the remaining rulesets.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewayRulesetPresenter)
      .do(async ctx => {
        let ruleset = await aiGatewayRulesetService.archive({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          ruleset: ctx.ruleset
        });

        return aiGatewayRulesetPresenter.present({ ruleset });
      }),

    reorder: aiGatewayRulesetGroup
      .post(
        instancePath('ai-gateway/rulesets/:rulesetId/reorder', 'aiGateway.rulesets.reorder'),
        {
          name: 'Reorder AI gateway ruleset',
          description:
            'Moves a shared ruleset in the priority order. When two shared rulesets assigned to the same subject disagree, the one listed first wins. Pass the ruleset to place it before or after.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          before_ruleset_id: v.optional(
            v.string({ description: 'Place the ruleset directly before this one.' })
          ),
          after_ruleset_id: v.optional(
            v.string({ description: 'Place the ruleset directly after this one.' })
          )
        })
      )
      .output(aiGatewayRulesetPresenter)
      .do(async ctx => {
        let ruleset = await aiGatewayRulesetService.reorder({
          instance: ctx.instance,
          ruleset: ctx.ruleset,
          beforeRulesetId: ctx.body.before_ruleset_id,
          afterRulesetId: ctx.body.after_ruleset_id
        });

        return aiGatewayRulesetPresenter.present({ ruleset });
      })
  }
);

let customOwnerFields = {
  scope: v.enumOf(['instance', 'token', 'consumer'], {
    description:
      'Whose custom rules: `instance` for the global rules that apply to everything, `token` or `consumer` for the rules of one of them.'
  }),
  token_id: v.optional(v.string({ description: 'Required for scope `token`.' })),
  consumer_id: v.optional(v.string({ description: 'Required for scope `consumer`.' }))
};

export let aiGatewayCustomRulesetController = Controller.create(
  {
    name: 'AI Gateway Custom Rules',
    description:
      'Every token and consumer can carry custom rules of its own, and the instance has global rules. They are rulesets that are created the first time you set a rule and cannot be assigned to anyone else.'
  },
  {
    get: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/custom-rules', 'aiGateway.customRules.get'), {
        name: 'List AI gateway custom rules',
        description:
          'Returns the custom ruleset of the global rules, a token or a consumer as a list that is empty until a rule has been set.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayRulesetPresenter)
      .query('default', Paginator.validate(v.object(customOwnerFields)))
      .do(async ctx => {
        let ruleset = await aiGatewayRulesetService.find({
          instance: ctx.instance,
          owner: toRulesetOwner(ctx.query)
        });

        return Paginator.present(staticList(ruleset ? [ruleset] : []), item =>
          aiGatewayRulesetPresenter.present({ ruleset: item })
        );
      }),

    update: aiGatewayInstanceGroup
      .put(instancePath('ai-gateway/custom-rules', 'aiGateway.customRules.update'), {
        name: 'Update AI gateway custom rules',
        description:
          'Sets the rules of the global ruleset, a token or a consumer, creating the ruleset on first use. Each section of `config` you send replaces that section.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          ...customOwnerFields,
          config: rulesetConfigUpdateValidator
        })
      )
      .output(aiGatewayRulesetPresenter)
      .do(async ctx => {
        let ruleset = await aiGatewayRulesetService.update({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          owner: toRulesetOwner(ctx.body),
          input: { config: toRulesetConfig(ctx.body.config) as any }
        });

        return aiGatewayRulesetPresenter.present({ ruleset });
      })
  }
);

export let aiGatewayRulesetAssignmentController = Controller.create(
  {
    name: 'AI Gateway Ruleset Assignments',
    description:
      'An assignment applies a shared ruleset to a consumer group, a consumer or a token. A subject can have several rulesets, and the order of their priority decides which one wins when they disagree.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(
        instancePath('ai-gateway/ruleset-assignments', 'aiGateway.rulesetAssignments.list'),
        {
          name: 'List AI gateway ruleset assignments',
          description:
            'Returns the assignments of a ruleset, or of a consumer group, consumer or token. Pass `ruleset_id`, or `subject_kind` together with `subject_id`.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayRulesetAssignmentPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            ruleset_id: v.optional(
              v.string({ description: 'Only assignments of this ruleset.' })
            ),
            subject_kind: v.optional(subjectKindValidator),
            subject_id: v.optional(
              v.string({ description: 'Only assignments to this group, consumer or token.' })
            )
          })
        )
      )
      .do(async ctx => {
        let ruleset = ctx.query.ruleset_id
          ? await aiGatewayRulesetService.get({
              instance: ctx.instance,
              rulesetId: ctx.query.ruleset_id
            })
          : undefined;

        let assignments = await aiGatewayRulesetAssignmentService.list({
          instance: ctx.instance,
          ruleset,
          subject:
            ctx.query.subject_kind && ctx.query.subject_id
              ? toSubject({ kind: ctx.query.subject_kind, id: ctx.query.subject_id })
              : undefined
        });

        return Paginator.present(staticList(assignments), assignment =>
          aiGatewayRulesetAssignmentPresenter.present({ assignment })
        );
      }),

    assign: aiGatewayRulesetGroup
      .post(
        instancePath(
          'ai-gateway/rulesets/:rulesetId/assignments',
          'aiGateway.rulesetAssignments.assign'
        ),
        {
          name: 'Assign AI gateway ruleset',
          description:
            'Assigns a ruleset to up to 100 consumer groups, consumers or tokens at once. Subjects that already have it keep their assignment. The everyone group cannot be assigned a ruleset, use the global rules instead.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          subjects: v.array(subjectValidator, {
            description: 'What to assign the ruleset to.',
            modifiers: [v.minLength(1), v.maxLength(maxSubjectsPerRequest)]
          })
        })
      )
      .outputList(aiGatewayRulesetAssignmentPresenter)
      .do(async ctx => {
        let assignments = await aiGatewayRulesetAssignmentService.assign({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          member: ctx.member ?? undefined,
          ruleset: ctx.ruleset,
          subjects: ctx.body.subjects.map(toSubject)
        });

        return Paginator.present(staticList(assignments), assignment =>
          aiGatewayRulesetAssignmentPresenter.present({ assignment })
        );
      }),

    unassign: aiGatewayRulesetGroup
      .post(
        instancePath(
          'ai-gateway/rulesets/:rulesetId/assignments/delete',
          'aiGateway.rulesetAssignments.unassign'
        ),
        {
          name: 'Unassign AI gateway ruleset',
          description:
            'Removes a ruleset from up to 100 consumer groups, consumers or tokens at once. Subjects that do not have it are ignored.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          subjects: v.array(subjectValidator, {
            description: 'What to remove the ruleset from.',
            modifiers: [v.minLength(1), v.maxLength(maxSubjectsPerRequest)]
          })
        })
      )
      .outputList(aiGatewayRulesetAssignmentPresenter)
      .do(async ctx => {
        let assignments = await aiGatewayRulesetAssignmentService.unassign({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          ruleset: ctx.ruleset,
          subjects: ctx.body.subjects.map(toSubject)
        });

        return Paginator.present(staticList(assignments), assignment =>
          aiGatewayRulesetAssignmentPresenter.present({ assignment })
        );
      }),

    setForSubject: aiGatewayInstanceGroup
      .put(
        instancePath('ai-gateway/ruleset-assignments', 'aiGateway.rulesetAssignments.set'),
        {
          name: 'Set AI gateway rulesets of a subject',
          description:
            'Replaces the rulesets assigned to one consumer group, consumer or token with the list you send. Rulesets missing from the list are unassigned.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          subject: subjectValidator,
          ruleset_ids: v.array(v.string(), {
            description: 'IDs of the shared rulesets the subject should have.',
            modifiers: [v.maxLength(maxRulesetsPerSubject)]
          })
        })
      )
      .outputList(aiGatewayRulesetAssignmentPresenter)
      .do(async ctx => {
        let assignments = await aiGatewayRulesetAssignmentService.setForSubject({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          member: ctx.member ?? undefined,
          subject: toSubject(ctx.body.subject),
          rulesetIds: ctx.body.ruleset_ids
        });

        return Paginator.present(staticList(assignments), assignment =>
          aiGatewayRulesetAssignmentPresenter.present({ assignment })
        );
      })
  }
);

export let aiGatewayEffectiveRulesController = Controller.create(
  {
    name: 'AI Gateway Effective Rules',
    description:
      'The effective rules show what a token, a consumer or the whole instance ends up with after every ruleset that applies has been combined, and which ruleset decided each rule.'
  },
  {
    get: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/effective-rules', 'aiGateway.effectiveRules.get'), {
        name: 'Get AI gateway effective rules',
        description:
          'Resolves the rulesets that apply to a token, a consumer or the instance, and returns the combined guardrails, caching, data handling and limits with the rulesets that decided them.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .query(
        'default',
        v.object({
          subject_kind: v.enumOf(['instance', 'token', 'consumer'], {
            description: 'What to resolve the rules for.'
          }),
          subject_id: v.optional(
            v.string({
              description:
                'ID of the token or consumer. Required unless `subject_kind` is `instance`.'
            })
          )
        })
      )
      .output(aiGatewayEffectiveRulesPresenter)
      .do(async ctx => {
        let { subject_kind, subject_id } = ctx.query;

        let subject =
          subject_kind == 'instance'
            ? ({ kind: 'instance' } as const)
            : subject_kind == 'token'
              ? ({
                  kind: 'token',
                  tokenId: requireParam({ subject_id }, 'subject_id')
                } as const)
              : ({
                  kind: 'consumer',
                  consumerId: requireParam({ subject_id }, 'subject_id')
                } as const);

        let rules = await aiGatewayRulesetAssignmentService.effective({
          instance: ctx.instance,
          subject
        });

        return aiGatewayEffectiveRulesPresenter.present({ rules });
      })
  }
);
