import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { telemetryExportEventType } from '../../types';
import { telemetryExportSourceKinds } from './_shared';

let snakeCaseKeys = (details: Record<string, unknown> | null) =>
  details
    ? Object.fromEntries(
        Object.entries(details).map(([key, value]) => [
          key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`),
          value
        ])
      )
    : null;

export let v1TelemetryExportEventPresenter = Presenter.create(telemetryExportEventType)
  .presenter(async ({ event, destination }) => ({
    object: 'organization.telemetry_export.event' as const,

    id: event.id,
    destination_id: destination.id,
    type: event.type,
    message: event.message,
    details: snakeCaseKeys(event.details as Record<string, unknown> | null),
    source_kind: event.sourceKind,

    created_at: event.createdAt
  }))
  .schema(
    v.object({
      object: v.literal('organization.telemetry_export.event', {
        description: "String representing the object's type"
      }),

      id: v.string({ description: "The event's unique identifier" }),
      destination_id: v.string({
        description: 'The ID of the destination the event belongs to'
      }),
      type: v.enumOf(
        [
          'destination_created',
          'destination_updated',
          'destination_enabled',
          'destination_disabled',
          'destination_resumed',
          'destination_migrated',
          'test_succeeded',
          'test_failed',
          'delivery_error',
          'delivery_paused',
          'delivery_recovered',
          'gap'
        ],
        { description: 'What happened' }
      ),
      message: v.nullable(v.string({ description: 'A readable explanation of the event' })),
      details: v.nullable(
        v.record(v.any(), {
          description: 'More about the event, such as the HTTP status a delivery failed with'
        })
      ),
      source_kind: v.nullable(
        v.enumOf(telemetryExportSourceKinds, {
          description: 'The kind of data the event is about, if it is about one'
        })
      ),

      created_at: v.date({ description: 'When the event happened' })
    })
  )
  .build();
