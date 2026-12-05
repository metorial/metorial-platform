import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { logDrainService, type LogDrainScope } from '@mtsrc/ai-gateway-module-drains';
import type { Instance, Organization } from '@mtsrc/ai-gateway-db';
import {
  logDrainFilterSchema,
  logDrainProviders,
  logDrainStatuses
} from '@mtsrc/ai-gateway-spec';
import { logDrainPresenter, logDrainWithSecretPresenter } from '../presenters/logDrain';
import { app, instanceApp } from './_app';
import { idList } from './_filters';

let scopeIds = { organizationId: v.string(), instanceId: v.string() };

let nameField = v.string({ modifiers: [v.minLength(1), v.maxLength(200)] });

let pageLimit = v.optional(
  v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(500)] })
);

let defaultPageLimit = 100;

let drainScope = (ctx: { organization: Organization; instance: Instance }): LogDrainScope => ({
  organization: ctx.organization,
  instance: ctx.instance
});

let getLogDrain = async (scope: LogDrainScope, logDrainId: string) =>
  await logDrainService.getLogDrainById({ scope, logDrainId });

let presentPage = (page: {
  items: Parameters<typeof logDrainPresenter>[0][];
  hasMore: boolean;
  nextCursor: string | null;
}) => ({
  items: page.items.map(logDrainPresenter),
  hasMore: page.hasMore,
  nextCursor: page.nextCursor
});

export let logDrainController = app.controller({
  create: instanceApp
    .handler()
    .input(
      v.object({
        ...scopeIds,
        name: nameField,
        provider: v.enumOf(logDrainProviders),
        config: v.record(v.any()),
        secret: v.optional(v.any()),
        filter: v.optional(logDrainFilterSchema),
        includeContent: v.optional(v.boolean())
      })
    )
    .do(async ctx =>
      logDrainWithSecretPresenter(
        await logDrainService.createLogDrain({ scope: drainScope(ctx), input: ctx.input })
      )
    ),

  get: instanceApp
    .handler()
    .input(v.object({ ...scopeIds, logDrainId: v.string() }))
    .do(async ctx =>
      logDrainPresenter(await getLogDrain(drainScope(ctx), ctx.input.logDrainId))
    ),

  list: instanceApp
    .handler()
    .input(
      Paginator.validate(
        v.object({
          ...scopeIds,
          ids: idList,
          providers: v.optional(v.array(v.enumOf(logDrainProviders))),
          statuses: v.optional(v.array(v.enumOf(logDrainStatuses)))
        })
      )
    )
    .do(async ctx => {
      let paginator = await logDrainService.listLogDrains({
        scope: drainScope(ctx),
        ids: ctx.input.ids,
        providers: ctx.input.providers,
        statuses: ctx.input.statuses
      });
      let list = await paginator.run(ctx.input);

      return Paginator.presentLight(list, logDrainPresenter);
    }),

  update: instanceApp
    .handler()
    .input(
      v.object({
        ...scopeIds,
        logDrainId: v.string(),
        name: v.optional(nameField),
        config: v.optional(v.record(v.any())),
        secret: v.optional(v.any()),
        filter: v.optional(logDrainFilterSchema),
        includeContent: v.optional(v.boolean()),
        status: v.optional(v.enumOf(['active', 'paused']))
      })
    )
    .do(async ctx => {
      let logDrain = await logDrainService.updateLogDrain({
        logDrain: await getLogDrain(drainScope(ctx), ctx.input.logDrainId),
        input: ctx.input
      });

      return logDrainPresenter(logDrain);
    }),

  rotateSecret: instanceApp
    .handler()
    .input(v.object({ ...scopeIds, logDrainId: v.string() }))
    .do(async ctx =>
      logDrainWithSecretPresenter(
        await logDrainService.rotateLogDrainSecret({
          logDrain: await getLogDrain(drainScope(ctx), ctx.input.logDrainId)
        })
      )
    ),

  delete: instanceApp
    .handler()
    .input(v.object({ ...scopeIds, logDrainId: v.string() }))
    .do(async ctx => {
      let logDrain = await logDrainService.deleteLogDrain({
        logDrain: await getLogDrain(drainScope(ctx), ctx.input.logDrainId)
      });

      return logDrainPresenter(logDrain);
    }),

  // The calls below are for the log delivery service, across all instances.
  listActive: app
    .handler()
    .input(v.object({ cursor: v.optional(v.string()), limit: pageLimit }))
    .do(async ctx =>
      presentPage(
        await logDrainService.listActiveLogDrains({
          after: ctx.input.cursor,
          limit: ctx.input.limit ?? defaultPageLimit
        })
      )
    ),

  changesSince: app
    .handler()
    .input(
      v.object({ updatedAfter: v.date(), cursor: v.optional(v.string()), limit: pageLimit })
    )
    .do(async ctx =>
      presentPage(
        await logDrainService.listLogDrainChanges({
          updatedAfter: ctx.input.updatedAfter,
          after: ctx.input.cursor,
          limit: ctx.input.limit ?? defaultPageLimit
        })
      )
    ),

  getSecret: app
    .handler()
    .input(v.object({ logDrainId: v.string() }))
    .do(async ctx => ({
      object: 'ai_gateway#log_drain.secret',
      logDrainId: ctx.input.logDrainId,
      secret: await logDrainService.getLogDrainSecret({ logDrainId: ctx.input.logDrainId })
    })),

  reportStatus: app
    .handler()
    .input(
      v.object({
        logDrainId: v.string(),
        status: v.optional(v.enumOf(['active', 'paused_by_error'])),
        statusMessage: v.optional(v.nullable(v.string({ modifiers: [v.maxLength(2000)] }))),
        lastDeliveredAt: v.optional(v.date()),
        lagSeconds: v.optional(
          v.nullable(v.number({ modifiers: [v.integer(), v.minValue(0)] }))
        )
      })
    )
    .do(async ctx => logDrainPresenter(await logDrainService.reportLogDrainStatus(ctx.input)))
});
