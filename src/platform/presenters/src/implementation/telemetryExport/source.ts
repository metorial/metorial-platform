import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { telemetryExportSourceType } from '../../types';
import {
  presentTelemetryExportTarget,
  telemetryExportSourceKinds,
  telemetryExportTargetSchema
} from './_shared';

export let v1TelemetryExportSourcePresenter = Presenter.create(telemetryExportSourceType)
  .presenter(async ({ source, organization }) => ({
    object: 'organization.telemetry_export.source' as const,

    kind: source.kind,
    organization_id: organization.id,
    name: source.name,
    description: source.description,
    available: source.available,
    signals: source.signals,
    status: source.status,

    filter: {
      project_ids: source.filter.projectIds ?? [],
      instance_ids: source.filter.instanceIds ?? [],
      types: source.filter.types ?? []
    },
    destination_ids: source.destinationIds,
    targets: source.targets.map(presentTelemetryExportTarget),

    created_at: source.createdAt,
    updated_at: source.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('organization.telemetry_export.source', {
        description: "String representing the object's type"
      }),

      kind: v.enumOf(telemetryExportSourceKinds, {
        description:
          'The kind of data the source exports. Each organization has one source per kind.'
      }),
      organization_id: v.string({
        description: 'The ID of the organization the source belongs to'
      }),
      name: v.string({ description: "The source's name" }),
      description: v.string({ description: 'What data the source exports' }),
      available: v.boolean({
        description:
          'Whether the source can be turned on yet. Unavailable sources are coming soon.'
      }),
      signals: v.array(v.enumOf(['log', 'span', 'metric']), {
        description: 'The kinds of telemetry the source produces'
      }),
      status: v.enumOf(['active', 'inactive'], {
        description: 'Whether the source exports data to its destinations'
      }),

      filter: v.object(
        {
          project_ids: v.array(v.string(), {
            description: 'Only export data from these projects. Empty exports every project.'
          }),
          instance_ids: v.array(v.string(), {
            description: 'Only export data from these instances. Empty exports every instance.'
          }),
          types: v.array(v.string(), {
            description:
              'Only export records of these types, such as `organization.member.create`. Empty exports every type.'
          })
        },
        { description: 'Which records the source exports' }
      ),
      destination_ids: v.array(v.string(), {
        description: 'The IDs of the destinations the source exports to'
      }),
      targets: v.array(telemetryExportTargetSchema, {
        description: 'Delivery state for each destination the source exports to'
      }),

      created_at: v.nullable(
        v.date({ description: 'When the source was first configured, if it has been' })
      ),
      updated_at: v.nullable(v.date({ description: 'When the source was last updated' }))
    })
  )
  .build();
