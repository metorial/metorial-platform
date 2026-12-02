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
  limitModeValidator,
  limitNameValidator
} from './_validators';

let limitScopes = ['instance', 'token', 'consumer'] as const;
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
      'A limit caps what the AI gateway lets through per window, counting requests, tokens or spend. It applies to everyone in the instance, to one consumer, or to one token.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/limits', 'aiGateway.limits.list'), {
        name: 'List AI gateway limits',
        description:
          'Returns a paginated list of limits with their current usage. Without `scope`, `token_id` or `consumer_id`, only limits that apply to everyone in the instance are returned.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayLimitPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            scope: v.optional(
              v.union([v.enumOf(limitScopes), v.array(v.enumOf(limitScopes))]),
              {
                description:
                  'Only limits of one of these scopes. Combine scopes to list limits of several kinds at once.'
              }
            ),
            token_id: v.optional(
              v.string({
                description:
                  'Only limits that count this token. Implies `scope` `token` when `scope` is omitted.'
              })
            ),
            consumer_id: v.optional(
              v.string({
                description:
                  'Only limits that count this consumer. Implies `scope` `consumer` when `scope` is omitted.'
              })
            ),
            metric: v.optional(
              v.union([v.enumOf(limitMetrics), v.array(v.enumOf(limitMetrics))]),
              { description: 'Only limits that count one of these metrics.' }
            ),
            mode: v.optional(v.union([v.enumOf(limitModes), v.array(v.enumOf(limitModes))]), {
              description: 'Only limits in one of these modes.'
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
          scopes: normalizeArrayParam(ctx.query.scope),
          tokenId: ctx.query.token_id,
          consumerId: ctx.query.consumer_id,
          metrics: normalizeArrayParam(ctx.query.metric),
          modes: normalizeArrayParam(ctx.query.mode),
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
          'Creates a limit. A limit counts independently of the others, and the lowest enforced limit for a metric and window applies.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          scope: v.enumOf(limitScopes, {
            description:
              'Whose usage the limit counts: everyone in the instance, one token, or one consumer.'
          }),
          token_id: v.optional(
            v.string({ description: 'Token to count. Required for scope `token`.' })
          ),
          consumer_id: v.optional(
            v.string({ description: 'Consumer to count. Required for scope `consumer`.' })
          ),
          name: v.optional(limitNameValidator),
          metric: limitMetricValidator,
          amount: limitAmountValidator,
          interval: limitIntervalValidator,
          mode: v.optional(limitModeValidator)
        })
      )
      .output(aiGatewayLimitPresenter)
      .do(async ctx => {
        let limit = await aiGatewayLimitService.create({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          member: ctx.member ?? undefined,
          input: {
            scope: ctx.body.scope,
            tokenId: ctx.body.token_id,
            consumerId: ctx.body.consumer_id,
            name: ctx.body.name,
            metric: ctx.body.metric,
            amount: ctx.body.amount,
            interval: ctx.body.interval,
            mode: ctx.body.mode
          }
        });

        return await presentLimit(ctx.instance, limit);
      }),

    update: aiGatewayLimitGroup
      .patch(instancePath('ai-gateway/limits/:limitId', 'aiGateway.limits.update'), {
        name: 'Update AI gateway limit',
        description:
          'Updates a limit. Omitted fields keep their current value. The scope, token, consumer and metric cannot be changed.'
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
          mode: v.optional(limitModeValidator)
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
            mode: ctx.body.mode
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
