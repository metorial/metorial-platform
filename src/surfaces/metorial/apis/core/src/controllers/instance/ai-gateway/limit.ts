import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  aiGatewayConsumerService,
  aiGatewayLimitService,
  type AiGatewayLimit,
  type ScopedInstance
} from '@metorial/module-ai-gateway';
import { aiGatewayLimitPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';
import {
  limitAmountValidator,
  limitIntervalValidator,
  limitMetricValidator,
  limitEnforcedValidator,
  limitModeValidator,
  limitNameValidator,
  limitPoolValidator
} from './_validators';
import { idFilter } from './_filters';
import { ownerBodyFields, ownerFilterFields, toOwnerFilter, toRulesetOwner } from './_owner';

let limitPools = ['member', 'shared'] as const;
let limitMetrics = ['requests', 'tokens', 'spend_usd'] as const;
let limitModes = ['enforce', 'monitor'] as const;

export let aiGatewayLimitGroup = aiGatewayInstanceGroup.use(async ctx => {
  let limit = await aiGatewayLimitService.get({
    instance: ctx.instance,
    limitId: requireParam(ctx.params, 'limitId')
  });

  return { limit };
});

let presentLimits = async (instance: ScopedInstance, limits: AiGatewayLimit[]) => {
  let consumers = await aiGatewayConsumerService.findForRefs({
    instance,
    refs: limits.map(limit => limit.consumerRef)
  });

  return (limit: AiGatewayLimit) =>
    aiGatewayLimitPresenter.present({ limit, consumer: consumers.get(limit.consumerRef) });
};

let presentLimit = async (instance: ScopedInstance, limit: AiGatewayLimit) =>
  (await presentLimits(instance, [limit]))(limit);

export let aiGatewayLimitController = Controller.create(
  {
    name: 'AI Gateway Limits',
    description:
      'A limit caps what the AI gateway lets through per window, counting requests, tokens or spend. It belongs to a ruleset: the global rules, a shared ruleset assigned to consumers and groups, or the custom rules of one consumer or token.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/limits', 'aiGateway.limits.list'), {
        name: 'List AI gateway limits',
        description:
          'Returns a paginated list of limits with their current usage. Without `scope`, `token_id`, `consumer_id` or `ruleset_id`, the limits of every ruleset are returned.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayLimitPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            ...ownerFilterFields,
            metric: v.optional(
              v.union([v.enumOf(limitMetrics), v.array(v.enumOf(limitMetrics))]),
              { description: 'Only limits that count one of these metrics.' }
            ),
            mode: v.optional(v.union([v.enumOf(limitModes), v.array(v.enumOf(limitModes))]), {
              description: 'Only limits in one of these modes.'
            }),
            pool: v.optional(v.union([v.enumOf(limitPools), v.array(v.enumOf(limitPools))]), {
              description: 'Only limits that count in one of these pools.'
            }),
            id: v.optional(v.union([v.string(), v.array(v.string())]), {
              description: 'Only limits with one of these IDs.'
            })
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayLimitService.list({
          instance: ctx.instance,
          owner: toOwnerFilter(ctx.query),
          metrics: normalizeArrayParam(ctx.query.metric),
          modes: normalizeArrayParam(ctx.query.mode),
          pools: normalizeArrayParam(ctx.query.pool),
          ids: normalizeArrayParam(ctx.query.id)
        });
        let list = await paginator.run(ctx.query);
        let present = await presentLimits(ctx.instance, list.items);

        return Paginator.present(list, present);
      }),

    get: aiGatewayLimitGroup
      .get(instancePath('ai-gateway/limits/:limitId', 'aiGateway.limits.get'), {
        name: 'Get AI gateway limit',
        description: 'Retrieves a limit with its current usage.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayLimitPresenter)
      .do(async ctx => await presentLimit(ctx.instance, ctx.limit)),

    create: aiGatewayInstanceGroup
      .post(instancePath('ai-gateway/limits', 'aiGateway.limits.create'), {
        name: 'Create AI gateway limit',
        description:
          'Creates a limit in a ruleset. A limit counts independently of the others, and every limit that applies to a request has to have room left.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          ...ownerBodyFields,
          name: v.optional(limitNameValidator),
          metric: limitMetricValidator,
          amount: limitAmountValidator,
          interval: limitIntervalValidator,
          mode: v.optional(limitModeValidator),
          pool: v.optional(limitPoolValidator),
          enforced: v.optional(limitEnforcedValidator)
        })
      )
      .output(aiGatewayLimitPresenter)
      .do(async ctx => {
        let limit = await aiGatewayLimitService.create({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          member: ctx.member ?? undefined,
          owner: toRulesetOwner(ctx.body),
          input: {
            name: ctx.body.name,
            metric: ctx.body.metric,
            amount: ctx.body.amount,
            interval: ctx.body.interval,
            mode: ctx.body.mode,
            pool: ctx.body.pool,
            enforced: ctx.body.enforced
          }
        });

        return await presentLimit(ctx.instance, limit);
      }),

    update: aiGatewayLimitGroup
      .patch(instancePath('ai-gateway/limits/:limitId', 'aiGateway.limits.update'), {
        name: 'Update AI gateway limit',
        description:
          'Updates a limit. Omitted fields keep their current value. The ruleset, metric and pool cannot be changed.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          name: v.optional(
            v.nullable(limitNameValidator, {
              description: 'Display name. Pass `null` to remove the name.'
            })
          ),
          amount: v.optional(limitAmountValidator),
          interval: v.optional(limitIntervalValidator),
          mode: v.optional(limitModeValidator),
          enforced: v.optional(limitEnforcedValidator)
        })
      )
      .output(aiGatewayLimitPresenter)
      .do(async ctx => {
        let limit = await aiGatewayLimitService.update({
          instance: ctx.instance,
          limit: ctx.limit,
          auditScope: ctx.auditScope,
          input: {
            name: ctx.body.name,
            amount: ctx.body.amount,
            interval: ctx.body.interval,
            mode: ctx.body.mode,
            enforced: ctx.body.enforced
          }
        });

        return await presentLimit(ctx.instance, limit);
      }),

    delete: aiGatewayLimitGroup
      .delete(instancePath('ai-gateway/limits/:limitId', 'aiGateway.limits.delete'), {
        name: 'Delete AI gateway limit',
        description:
          'Permanently deletes a limit and the alerts that watch it. Requests are no longer counted against it.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewayLimitPresenter)
      .do(async ctx => {
        let limit = await aiGatewayLimitService.delete({
          instance: ctx.instance,
          limit: ctx.limit,
          auditScope: ctx.auditScope
        });

        return await presentLimit(ctx.instance, limit);
      })
  }
);
