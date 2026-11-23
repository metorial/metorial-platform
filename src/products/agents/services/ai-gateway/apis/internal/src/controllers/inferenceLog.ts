import { v } from '@lowerdeck/validation';
import {
  inferenceLogExportService,
  inferenceLogService,
  maxExportPageSize,
  usageIntervalSlugs
} from '@mtsrc/ai-gateway-module-logs';
import {
  logFilterSchema,
  usageFilterSchema,
  usageGroupBys,
  usageOrderBys,
  usageTimelineGroupBys
} from '@mtsrc/ai-gateway-spec';
import { inferenceLogPresenter } from '../presenters/inferenceLog';
import { app, instanceApp, organizationApp } from './_app';

export let inferenceLogController = app.controller({
  list: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        filter: v.optional(logFilterSchema),
        requestId: v.optional(v.string({ modifiers: [v.minLength(1), v.maxLength(200)] })),
        after: v.optional(v.string()),
        before: v.optional(v.string()),
        limit: v.optional(
          v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(100)] })
        )
      })
    )
    .do(async ctx => {
      let page = await inferenceLogService.listLogs({
        instance: ctx.instance,
        filter: ctx.input.filter,
        requestId: ctx.input.requestId,
        after: ctx.input.after,
        before: ctx.input.before,
        limit: ctx.input.limit
      });

      return {
        items: page.items.map(log => inferenceLogPresenter(log)),
        pagination: page.pagination,
        cursors: page.cursors
      };
    }),

  get: organizationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        inferenceLogId: v.string(),
        includeContent: v.optional(v.boolean())
      })
    )
    .do(async ctx => {
      let { log, content } = await inferenceLogService.getLog({
        organizationId: ctx.organization.id,
        logId: ctx.input.inferenceLogId,
        includeContent: ctx.input.includeContent
      });

      return inferenceLogPresenter(log, ctx.input.includeContent ? content : undefined);
    }),

  usageBreakdown: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        filter: usageFilterSchema,
        groupBy: v.optional(v.enumOf(usageGroupBys)),
        orderBy: v.optional(v.enumOf(usageOrderBys)),
        limit: v.optional(
          v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(100)] })
        ),
        compareToPrevious: v.optional(v.boolean())
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#usage_breakdown',
      ...(await inferenceLogService.usageBreakdown({
        instance: ctx.instance,
        filter: ctx.input.filter,
        groupBy: ctx.input.groupBy,
        orderBy: ctx.input.orderBy,
        limit: ctx.input.limit,
        compareToPrevious: ctx.input.compareToPrevious
      }))
    })),

  usageTimeline: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        filter: usageFilterSchema,
        interval: v.optional(v.enumOf(usageIntervalSlugs)),
        groupBy: v.optional(v.enumOf(usageTimelineGroupBys))
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#usage_timeline',
      ...(await inferenceLogService.usageTimeline({
        instance: ctx.instance,
        filter: ctx.input.filter,
        interval: ctx.input.interval,
        groupBy: ctx.input.groupBy
      }))
    })),

  exportPage: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        filter: usageFilterSchema,
        includeContent: v.optional(v.boolean()),
        cursor: v.optional(v.string()),
        limit: v.optional(
          v.number({
            modifiers: [v.integer(), v.minValue(1), v.maxValue(maxExportPageSize)]
          })
        )
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#inference_log_export_page',
      ...(await inferenceLogExportService.exportPage({
        organizationId: ctx.organization.id,
        instanceId: ctx.instance.id,
        instanceOid: ctx.instance.oid,
        filter: ctx.input.filter,
        includeContent: ctx.input.includeContent,
        cursor: ctx.input.cursor,
        limit: ctx.input.limit
      }))
    }))
});
