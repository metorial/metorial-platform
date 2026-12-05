import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import {
  telemetryExportDestinationTestType,
  telemetryExportDestinationType
} from '../../types';
import { telemetryExportHealthStates, telemetryExportSourceKinds } from './_shared';

export let v1TelemetryExportDestinationPresenter = Presenter.create(
  telemetryExportDestinationType
)
  .presenter(async ({ destination, organization }) => ({
    object: 'organization.telemetry_export.destination' as const,

    id: destination.id,
    organization_id: organization.id,
    provider: destination.provider,
    name: destination.name,
    description: destination.description,
    status: destination.status,
    config: destination.config,

    health: {
      status: destination.health.status,
      last_error_message: destination.health.lastErrorMessage,
      last_error_at: destination.health.lastErrorAt,
      last_delivered_at: destination.health.lastDeliveredAt
    },
    source_kinds: destination.sourceKinds,
    audit_log_stream_id: destination.legacyAuditLogStreamId,

    created_at: destination.createdAt,
    updated_at: destination.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('organization.telemetry_export.destination', {
        description: "String representing the object's type"
      }),

      id: v.string({ description: "The destination's unique identifier" }),
      organization_id: v.string({
        description: 'The ID of the organization the destination belongs to'
      }),
      provider: v.enumOf(['datadog', 'splunk'], {
        description: 'The service the destination delivers data to'
      }),
      name: v.string({ description: "The destination's name" }),
      description: v.nullable(v.string({ description: "The destination's description" })),
      status: v.enumOf(['active', 'disabled'], {
        description:
          'Whether the destination receives data. A disabled destination keeps its settings.'
      }),
      config: v.record(v.any(), {
        description:
          'The connection settings without secrets, such as the Datadog site or the Splunk endpoint'
      }),

      health: v.object(
        {
          status: v.enumOf(telemetryExportHealthStates, {
            description: 'The worst delivery health of any source exporting to the destination'
          }),
          last_error_message: v.nullable(
            v.string({
              description: 'The error behind the current status, if it is not healthy'
            })
          ),
          last_error_at: v.nullable(
            v.date({ description: 'When that error happened, if the status is not healthy' })
          ),
          last_delivered_at: v.nullable(
            v.date({ description: 'When data was last delivered to the destination' })
          )
        },
        { description: 'How delivery to the destination is going' }
      ),
      source_kinds: v.array(v.enumOf(telemetryExportSourceKinds), {
        description: 'The kinds of data exported to the destination'
      }),
      audit_log_stream_id: v.nullable(
        v.string({
          description:
            'The ID of the audit log stream the destination was migrated from, if any'
        })
      ),

      created_at: v.date({ description: 'When the destination was created' }),
      updated_at: v.date({ description: 'When the destination was last updated' })
    })
  )
  .build();

export let v1TelemetryExportDestinationTestPresenter = Presenter.create(
  telemetryExportDestinationTestType
)
  .presenter(async ({ destination, result }) => ({
    object: 'organization.telemetry_export.destination_test' as const,

    destination_id: destination.id,
    success: result.success,
    error: result.error
      ? {
          code: result.error.code,
          message: result.error.message,
          http_status_code: result.error.httpStatusCode
        }
      : null
  }))
  .schema(
    v.object({
      object: v.literal('organization.telemetry_export.destination_test', {
        description: "String representing the object's type"
      }),

      destination_id: v.string({ description: 'The ID of the tested destination' }),
      success: v.boolean({ description: 'Whether the destination accepted the test record' }),
      error: v.nullable(
        v.object(
          {
            code: v.enumOf(['network_error', 'provider_error', 'http_error'], {
              description:
                'What went wrong: the provider could not be reached, it rejected the request, or it answered with an unexpected HTTP status'
            }),
            message: v.string({ description: 'A readable description of the error' }),
            http_status_code: v.nullable(
              v.number({ description: 'The HTTP status the provider answered with, if any' })
            )
          },
          { description: 'Why the destination rejected the test record, if it did' }
        )
      )
    })
  )
  .build();
