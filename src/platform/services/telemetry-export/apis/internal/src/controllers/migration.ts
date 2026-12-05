import { v } from '@lowerdeck/validation';
import { migrationService } from '@mtsrc/telemetry-export-module-config';
import { destinationProviders } from '@mtsrc/telemetry-export-spec';
import { sourcePresenter } from '../presenters';
import { organizationApp } from './_app';

export let migrationController = organizationApp.controller({
  importLegacyAuditLogStreams: organizationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        streams: v.array(
          v.object({
            legacyAuditLogStreamId: v.string(),
            provider: v.enumOf(destinationProviders),
            name: v.string(),
            config: v.record(v.any()),
            enabled: v.boolean(),
            isPausedDueToError: v.boolean(),
            errorMessage: v.optional(v.nullable(v.string())),
            skipThroughSourceKey: v.optional(v.nullable(v.string()))
          })
        )
      })
    )
    .do(async ctx => {
      let result = await migrationService.importLegacyAuditLogStreams({
        organization: ctx.organization,
        streams: ctx.input.streams
      });

      return { source: sourcePresenter(result.source), destinations: result.destinations };
    })
});
