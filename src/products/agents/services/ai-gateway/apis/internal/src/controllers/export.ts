import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { gatewayExportService } from '@mtsrc/ai-gateway-module-exports';
import {
  exportFilterSchema,
  exportFormats,
  exportIntervals,
  exportKinds,
  usageGroupBys
} from '@mtsrc/ai-gateway-spec';
import { exportPresenter } from '../presenters/export';
import { app, instanceApp } from './_app';
import { idList } from './_filters';

let exportInput = {
  organizationId: v.string(),
  instanceId: v.string(),
  exportId: v.string()
};

export let exportController = app.controller({
  create: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),

        kind: v.enumOf(exportKinds),
        format: v.enumOf(exportFormats),
        from: v.optional(v.date()),
        to: v.optional(v.date()),
        filter: v.optional(exportFilterSchema),
        groupBy: v.optional(v.enumOf(usageGroupBys)),
        interval: v.optional(v.enumOf(exportIntervals)),
        includeContent: v.optional(v.boolean()),

        fileRef: v.string({ modifiers: [v.minLength(1), v.maxLength(200)] }),
        createdBy: v.object({ type: v.string(), id: v.string() })
      })
    )
    .do(async ctx =>
      exportPresenter(
        await gatewayExportService.createExport({
          instance: ctx.instance,
          input: {
            kind: ctx.input.kind,
            format: ctx.input.format,
            from: ctx.input.from,
            to: ctx.input.to,
            filter: ctx.input.filter ?? {},
            groupBy: ctx.input.groupBy,
            interval: ctx.input.interval,
            includeContent: ctx.input.includeContent,
            fileRef: ctx.input.fileRef,
            createdBy: ctx.input.createdBy
          }
        })
      )
    ),

  get: instanceApp
    .handler()
    .input(v.object(exportInput))
    .do(async ctx =>
      exportPresenter(
        await gatewayExportService.getExportById({
          instance: ctx.instance,
          exportId: ctx.input.exportId
        })
      )
    ),

  list: instanceApp
    .handler()
    .input(
      Paginator.validate(
        v.object({ organizationId: v.string(), instanceId: v.string(), ids: idList })
      )
    )
    .do(async ctx => {
      let paginator = await gatewayExportService.listExports({
        instance: ctx.instance,
        ids: ctx.input.ids
      });
      let list = await paginator.run(ctx.input);

      return Paginator.presentLight(list, exportPresenter);
    }),

  cancel: instanceApp
    .handler()
    .input(v.object(exportInput))
    .do(async ctx => {
      let gatewayExport = await gatewayExportService.getExportById({
        instance: ctx.instance,
        exportId: ctx.input.exportId
      });

      return exportPresenter(await gatewayExportService.cancelExport({ gatewayExport }));
    }),

  getDownloadUrl: instanceApp
    .handler()
    .input(v.object(exportInput))
    .do(async ctx => {
      let gatewayExport = await gatewayExportService.getExportById({
        instance: ctx.instance,
        exportId: ctx.input.exportId
      });

      return {
        object: 'ai_gateway#export_download_url',
        ...(await gatewayExportService.getDownloadUrl({ gatewayExport }))
      };
    })
});
