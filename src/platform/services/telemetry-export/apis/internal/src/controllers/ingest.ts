import { v } from '@lowerdeck/validation';
import { ingestService } from '@mtsrc/telemetry-export-module-pipeline';
import {
  exportRecordSchema,
  maxRecordsPerPush,
  sourceKinds
} from '@mtsrc/telemetry-export-spec';
import { app } from './_app';

export let ingestController = app.controller({
  push: app
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        source: v.enumOf(sourceKinds),
        idempotencyKey: v.string({ modifiers: [v.minLength(1), v.maxLength(300)] }),
        records: v.array(exportRecordSchema, { modifiers: [v.maxLength(maxRecordsPerPush)] })
      })
    )
    .do(async ctx => await ingestService.push(ctx.input))
});
