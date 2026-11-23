import { v } from '@lowerdeck/validation';
import { aiGatewayUsageService } from '@metorial/module-ai-gateway';
import {
  aiGatewayUsageBreakdownPresenter,
  aiGatewayUsageTimelinePresenter
} from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { aiGatewayInstanceGroup, aiGatewayReadScopes } from './_middleware';
import {
  toAiGatewayUsageFilter,
  usageFilterQueryFields,
  usageRangeQueryFields
} from './_usageFilter';

let groupBys = [
  'model',
  'provider',
  'provider_connection',
  'token',
  'consumer',
  'virtual_model',
  'rule',
  'status',
  'error_code',
  'source'
] as const;

let timelineGroupBys = [
  'model',
  'provider',
  'provider_connection',
  'token',
  'consumer',
  'virtual_model',
  'rule',
  'source'
] as const;

let groupByDescription =
  'model, provider, provider_connection (`metorial` for the Metorial provider), token (`playground` for playground sessions), consumer, virtual_model, rule (`<virtual_model_id>:<rule_id>`), status, error_code or source';

export let aiGatewayUsageController = Controller.create(
  {
    name: 'AI gateway usage',
    description:
      'Requests, tokens, cost and latency of the AI gateway, in total, per group or over time. Built from inference logs, so it covers the configured log retention.'
  },
  {
    breakdown: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/usage/breakdown', 'aiGateway.usage.breakdown'), {
        name: 'Get AI gateway usage breakdown',
        description:
          'Returns usage totals for a range, optionally grouped by a dimension such as model or token. Groups past the limit are summed into other.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .query(
        'default',
        v.object({
          ...usageRangeQueryFields,
          ...usageFilterQueryFields,
          group_by: v.optional(
            v.enumOf(groupBys, {
              description: `The dimension to group by: ${groupByDescription}. Omit for totals only.`
            })
          ),
          order_by: v.optional(
            v.enumOf(['requests', 'cost', 'tokens'], {
              description: 'What the largest groups are picked by. Defaults to cost.'
            })
          ),
          limit: v.optional(
            v.number({
              description: 'How many groups to return, from 1 to 100. Defaults to 10.',
              preprocessors: [value => (typeof value === 'string' ? Number(value) : value)],
              modifiers: [v.integer(), v.minValue(1), v.maxValue(100)]
            })
          ),
          compare_to_previous: v.optional(
            v.boolean({
              description:
                'Also return previous_total: the totals of the same-length range right before from'
            })
          )
        })
      )
      .output(aiGatewayUsageBreakdownPresenter)
      .do(async ctx => {
        let breakdown = await aiGatewayUsageService.breakdown({
          instance: ctx.instance,
          input: {
            filter: {
              ...toAiGatewayUsageFilter(ctx.query),
              from: ctx.query.from,
              to: ctx.query.to
            },
            groupBy: ctx.query.group_by,
            orderBy: ctx.query.order_by,
            limit: ctx.query.limit,
            compareToPrevious: ctx.query.compare_to_previous
          }
        });

        return aiGatewayUsageBreakdownPresenter.present({ breakdown });
      }),

    timeline: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/usage/timeline', 'aiGateway.usage.timeline'), {
        name: 'Get AI gateway usage timeline',
        description:
          'Returns usage in fixed-width buckets aligned to UTC, oldest first, optionally split into series by a dimension. A range can span at most 1500 buckets.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .query(
        'default',
        v.object({
          ...usageRangeQueryFields,
          ...usageFilterQueryFields,
          interval: v.optional(
            v.enumOf(['5m', '15m', '1h', '6h', '1d'], {
              description:
                'The width of every bucket. Omit to pick the smallest interval that gives at most 500 buckets.'
            })
          ),
          group_by: v.optional(
            v.enumOf(timelineGroupBys, {
              description:
                'Split every bucket into series by this dimension: the 8 largest groups over the whole range by cost, plus other. Omit for totals only.'
            })
          )
        })
      )
      .output(aiGatewayUsageTimelinePresenter)
      .do(async ctx => {
        let usage = await aiGatewayUsageService.timeline({
          instance: ctx.instance,
          input: {
            filter: {
              ...toAiGatewayUsageFilter(ctx.query),
              from: ctx.query.from,
              to: ctx.query.to
            },
            interval: ctx.query.interval,
            groupBy: ctx.query.group_by
          }
        });

        return aiGatewayUsageTimelinePresenter.present({ usage });
      })
  }
);
