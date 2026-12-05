import { notFoundError, ServiceError } from '@lowerdeck/error';
import { v } from '@lowerdeck/validation';
import { sourceService } from '@mtsrc/telemetry-export-module-config';
import { sourceFilterSchema, sourceKinds, sourceStatuses } from '@mtsrc/telemetry-export-spec';
import { sourcePresenter, targetPresenter } from '../presenters';
import { organizationApp } from './_app';

export let sourceController = organizationApp.controller({
  list: organizationApp
    .handler()
    .input(v.object({ organizationId: v.string() }))
    .do(async ctx =>
      (await sourceService.listSources({ organization: ctx.organization })).map(
        sourcePresenter
      )
    ),

  get: organizationApp
    .handler()
    .input(v.object({ organizationId: v.string(), kind: v.enumOf(sourceKinds) }))
    .do(async ctx =>
      sourcePresenter(
        await sourceService.getSource({ organization: ctx.organization, kind: ctx.input.kind })
      )
    ),

  update: organizationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        kind: v.enumOf(sourceKinds),
        status: v.optional(v.enumOf(sourceStatuses)),
        filter: v.optional(sourceFilterSchema),
        destinationIds: v.optional(v.array(v.string()))
      })
    )
    .do(async ctx =>
      sourcePresenter(
        await sourceService.updateSource({
          organization: ctx.organization,
          kind: ctx.input.kind,
          input: {
            status: ctx.input.status,
            filter: ctx.input.filter,
            destinationIds: ctx.input.destinationIds
          }
        })
      )
    ),

  listTargets: organizationApp
    .handler()
    .input(v.object({ organizationId: v.string(), kind: v.enumOf(sourceKinds) }))
    .do(async ctx => {
      let { source } = await sourceService.getSource({
        organization: ctx.organization,
        kind: ctx.input.kind
      });
      if (!source) throw new ServiceError(notFoundError('source'));

      return (await sourceService.listTargets({ organization: ctx.organization, source })).map(
        targetPresenter
      );
    })
});
