import { badRequestError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  telemetryExportDestinationProviders,
  telemetryExportDestinationService,
  telemetryExportDestinationStatuses,
  telemetryExportSourceKinds,
  telemetryExportSourceService,
  telemetryExportSourceStatuses,
  type TelemetryExportSourceKind
} from '@metorial/module-telemetry-export';
import {
  telemetryExportDestinationPresenter,
  telemetryExportDestinationTestPresenter,
  telemetryExportEventPresenter,
  telemetryExportSourcePresenter
} from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { checkAccess } from '../../../middleware/checkAccess';
import { hasFlags } from '../../../middleware/hasFlags';
import {
  organizationGroup,
  organizationManagementPath
} from '../../../middleware/organizationGroup';

let eventPageSize = 100;

let unpaginated = <T>(items: T[], hasNextPage = false) => ({
  items,
  pagination: { hasNextPage, hasPreviousPage: false }
});

let telemetryExportGroup = organizationGroup.use(hasFlags(['telemetry-export']));

let destinationGroup = telemetryExportGroup.use(async ctx => {
  if (!ctx.params.destinationId) {
    throw new ServiceError(badRequestError({ message: 'destinationId is required' }));
  }

  let destination = await telemetryExportDestinationService.getDestination({
    organization: ctx.organization,
    destinationId: ctx.params.destinationId
  });

  return { destination };
});

let sourceGroup = telemetryExportGroup.use(async ctx => {
  let kind = ctx.params.sourceKind as TelemetryExportSourceKind;
  if (!kind || !telemetryExportSourceKinds.includes(kind)) {
    throw new ServiceError(
      badRequestError({
        message: `sourceKind must be one of ${telemetryExportSourceKinds.join(', ')}`
      })
    );
  }

  return { sourceKind: kind };
});

let destinationConfig = v.record(v.any(), {
  description:
    'The connection settings for the provider. Datadog takes `apiKey` and `site`; Splunk takes `endpoint`, `token` and optionally `index`, `source` and `sourcetype`. Secrets are never returned.',
  examples: [{ apiKey: 'dd-api-key', site: 'datadoghq.com' }]
});

export let telemetryExportDestinationController = Controller.create(
  {
    name: 'Data export destination',
    description:
      'A data export destination is an external tool, such as Datadog or Splunk, that receives organization data. Sources choose which destinations they export to.'
  },
  {
    list: telemetryExportGroup
      .get(
        organizationManagementPath(
          'telemetry-export/destinations',
          'telemetryExport.destinations.list'
        ),
        {
          name: 'List data export destinations',
          description: "Returns the organization's data export destinations."
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:read'] }))
      .outputList(telemetryExportDestinationPresenter)
      .do(async ctx => {
        let destinations = await telemetryExportDestinationService.listDestinations({
          organization: ctx.organization
        });

        return Paginator.present(unpaginated(destinations), destination =>
          telemetryExportDestinationPresenter.present({
            destination,
            organization: ctx.organization
          })
        );
      }),

    get: destinationGroup
      .get(
        organizationManagementPath(
          'telemetry-export/destinations/:destinationId',
          'telemetryExport.destinations.get'
        ),
        {
          name: 'Get data export destination',
          description: 'Returns a data export destination.'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:read'] }))
      .output(telemetryExportDestinationPresenter)
      .do(async ctx =>
        telemetryExportDestinationPresenter.present({
          destination: ctx.destination,
          organization: ctx.organization
        })
      ),

    create: telemetryExportGroup
      .post(
        organizationManagementPath(
          'telemetry-export/destinations',
          'telemetryExport.destinations.create'
        ),
        {
          name: 'Create data export destination',
          description:
            'Creates a data export destination. It receives data once a source exports to it.'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:write'] }))
      .body(
        'default',
        v.object({
          provider: v.enumOf(telemetryExportDestinationProviders, {
            description: 'The service the destination delivers data to'
          }),
          name: v.string({
            description: "The destination's name",
            modifiers: [v.minLength(1), v.maxLength(200)]
          }),
          description: v.optional(
            v.string({
              description: "The destination's description",
              modifiers: [v.maxLength(2000)]
            })
          ),
          status: v.optional(
            v.enumOf(telemetryExportDestinationStatuses, {
              description:
                'Whether the destination receives data. Defaults to `active`; a disabled destination keeps its settings.'
            })
          ),
          config: destinationConfig
        })
      )
      .output(telemetryExportDestinationPresenter)
      .do(async ctx => {
        let destination = await telemetryExportDestinationService.createDestination({
          organization: ctx.organization,
          auditScope: ctx.auditScope,
          input: {
            provider: ctx.body.provider,
            name: ctx.body.name,
            description: ctx.body.description,
            status: ctx.body.status,
            config: ctx.body.config
          }
        });

        return telemetryExportDestinationPresenter.present({
          destination,
          organization: ctx.organization
        });
      }),

    update: destinationGroup
      .patch(
        organizationManagementPath(
          'telemetry-export/destinations/:destinationId',
          'telemetryExport.destinations.update'
        ),
        {
          name: 'Update data export destination',
          description:
            'Updates a data export destination. Config keys you send replace the stored ones; keys you leave out keep their value.'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:write'] }))
      .body(
        'default',
        v.object({
          name: v.optional(
            v.string({
              description: "The destination's name",
              modifiers: [v.minLength(1), v.maxLength(200)]
            })
          ),
          description: v.optional(
            v.nullable(
              v.string({
                description: "The destination's description. Send `null` to clear it.",
                modifiers: [v.maxLength(2000)]
              })
            )
          ),
          status: v.optional(
            v.enumOf(telemetryExportDestinationStatuses, {
              description: 'Whether the destination receives data'
            })
          ),
          config: v.optional(destinationConfig)
        })
      )
      .output(telemetryExportDestinationPresenter)
      .do(async ctx => {
        let destination = await telemetryExportDestinationService.updateDestination({
          organization: ctx.organization,
          auditScope: ctx.auditScope,
          destinationId: ctx.destination.id,
          input: {
            name: ctx.body.name,
            description: ctx.body.description,
            status: ctx.body.status,
            config: ctx.body.config
          }
        });

        return telemetryExportDestinationPresenter.present({
          destination,
          organization: ctx.organization
        });
      }),

    delete: destinationGroup
      .delete(
        organizationManagementPath(
          'telemetry-export/destinations/:destinationId',
          'telemetryExport.destinations.delete'
        ),
        {
          name: 'Delete data export destination',
          description:
            'Deletes a data export destination and removes it from every source. Data that was not delivered yet is dropped.'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:write'] }))
      .output(telemetryExportDestinationPresenter)
      .do(async ctx => {
        let destination = await telemetryExportDestinationService.deleteDestination({
          organization: ctx.organization,
          auditScope: ctx.auditScope,
          destinationId: ctx.destination.id
        });

        return telemetryExportDestinationPresenter.present({
          destination,
          organization: ctx.organization
        });
      }),

    resume: destinationGroup
      .post(
        organizationManagementPath(
          'telemetry-export/destinations/:destinationId/resume',
          'telemetryExport.destinations.resume'
        ),
        {
          name: 'Resume data export destination',
          description:
            'Resumes delivery to a destination that was paused after repeated errors. Delivery continues from where it stopped.'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:write'] }))
      .output(telemetryExportDestinationPresenter)
      .do(async ctx => {
        let destination = await telemetryExportDestinationService.resumeDestination({
          organization: ctx.organization,
          auditScope: ctx.auditScope,
          destinationId: ctx.destination.id
        });

        return telemetryExportDestinationPresenter.present({
          destination,
          organization: ctx.organization
        });
      }),

    test: destinationGroup
      .post(
        organizationManagementPath(
          'telemetry-export/destinations/:destinationId/test',
          'telemetryExport.destinations.test'
        ),
        {
          name: 'Test data export destination',
          description:
            'Sends a test record to the destination and reports whether the provider accepted it.'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:write'] }))
      .output(telemetryExportDestinationTestPresenter)
      .do(async ctx => {
        let result = await telemetryExportDestinationService.testDestination({
          organization: ctx.organization,
          destinationId: ctx.destination.id
        });

        return telemetryExportDestinationTestPresenter.present({
          destination: ctx.destination,
          result
        });
      }),

    listEvents: destinationGroup
      .get(
        organizationManagementPath(
          'telemetry-export/destinations/:destinationId/events',
          'telemetryExport.destinations.events.list'
        ),
        {
          name: 'List data export destination events',
          description: `Returns the ${eventPageSize} most recent delivery events of a destination, newest first: deliveries, errors, pauses and configuration changes.`
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:read'] }))
      .query(
        'default',
        v.object({
          before: v.optional(
            v.string({
              description:
                'Only return events older than the event with this ID. Pass the last ID of the previous page to read further back.'
            })
          )
        })
      )
      .outputList(telemetryExportEventPresenter)
      .do(async ctx => {
        let events = await telemetryExportDestinationService.listDestinationEvents({
          organization: ctx.organization,
          destinationId: ctx.destination.id,
          limit: eventPageSize,
          before: ctx.query.before
        });

        return Paginator.present(unpaginated(events, events.length == eventPageSize), event =>
          telemetryExportEventPresenter.present({ event, destination: ctx.destination })
        );
      })
  }
);

export let telemetryExportSourceController = Controller.create(
  {
    name: 'Data export source',
    description:
      'A data export source is one kind of organization data, such as audit logs, that can be exported. Each organization has one source per kind; turning it on sends its records to the destinations it lists.'
  },
  {
    list: telemetryExportGroup
      .get(
        organizationManagementPath('telemetry-export/sources', 'telemetryExport.sources.list'),
        {
          name: 'List data export sources',
          description:
            'Returns every kind of data the organization can export and how each is configured.'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:read'] }))
      .outputList(telemetryExportSourcePresenter)
      .do(async ctx => {
        let sources = await telemetryExportSourceService.listSources({
          organization: ctx.organization
        });

        return Paginator.present(unpaginated(sources), source =>
          telemetryExportSourcePresenter.present({ source, organization: ctx.organization })
        );
      }),

    get: sourceGroup
      .get(
        organizationManagementPath(
          'telemetry-export/sources/:sourceKind',
          'telemetryExport.sources.get'
        ),
        {
          name: 'Get data export source',
          description: 'Returns how one kind of data is exported.'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:read'] }))
      .output(telemetryExportSourcePresenter)
      .do(async ctx => {
        let source = await telemetryExportSourceService.getSource({
          organization: ctx.organization,
          kind: ctx.sourceKind
        });

        return telemetryExportSourcePresenter.present({
          source,
          organization: ctx.organization
        });
      }),

    update: sourceGroup
      .patch(
        organizationManagementPath(
          'telemetry-export/sources/:sourceKind',
          'telemetryExport.sources.update'
        ),
        {
          name: 'Update data export source',
          description:
            'Turns a source on or off, sets its filter and chooses its destinations. A newly added destination receives records from the moment it is added.'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization.telemetry_export:write'] }))
      .body(
        'default',
        v.object({
          status: v.optional(
            v.enumOf(telemetryExportSourceStatuses, {
              description: 'Whether the source exports data to its destinations'
            })
          ),
          filter: v.optional(
            v.object(
              {
                project_ids: v.optional(
                  v.array(v.string(), {
                    description:
                      'Only export data from these projects. Empty exports every project.'
                  })
                ),
                instance_ids: v.optional(
                  v.array(v.string(), {
                    description:
                      'Only export data from these instances. Empty exports every instance.'
                  })
                ),
                types: v.optional(
                  v.array(v.string(), {
                    description:
                      'Only export records of these types, such as `organization.member.create`. Empty exports every type.'
                  })
                )
              },
              { description: 'Which records the source exports. Replaces the current filter.' }
            )
          ),
          destination_ids: v.optional(
            v.array(v.string(), {
              description:
                'The IDs of the destinations the source exports to. Replaces the current list.'
            })
          )
        })
      )
      .output(telemetryExportSourcePresenter)
      .do(async ctx => {
        let source = await telemetryExportSourceService.updateSource({
          organization: ctx.organization,
          auditScope: ctx.auditScope,
          kind: ctx.sourceKind,
          input: {
            status: ctx.body.status,
            filter: ctx.body.filter
              ? {
                  projectIds: ctx.body.filter.project_ids,
                  instanceIds: ctx.body.filter.instance_ids,
                  types: ctx.body.filter.types
                }
              : undefined,
            destinationIds: ctx.body.destination_ids
          }
        });

        return telemetryExportSourcePresenter.present({
          source,
          organization: ctx.organization
        });
      })
  }
);
