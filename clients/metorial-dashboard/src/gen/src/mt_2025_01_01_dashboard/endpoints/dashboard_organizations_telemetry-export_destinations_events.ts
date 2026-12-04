import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardOrganizationsTelemetryExportDestinationsEventsListOutput,
  mapDashboardOrganizationsTelemetryExportDestinationsEventsListQuery,
  type DashboardOrganizationsTelemetryExportDestinationsEventsListOutput,
  type DashboardOrganizationsTelemetryExportDestinationsEventsListQuery
} from '../resources';

/**
 * @name Data export destination controller
 * @description A data export destination is an external tool, such as Datadog or Splunk, that receives organization data. Sources choose which destinations they export to.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardOrganizationsTelemetryExportDestinationsEventsEndpoint {
  constructor(private readonly _manager: MetorialEndpointManager<any>) {}

  // thin proxies so method bodies stay unchanged
  private _get(request: any) {
    return this._manager._get(request);
  }
  private _post(request: any) {
    return this._manager._post(request);
  }
  private _put(request: any) {
    return this._manager._put(request);
  }
  private _patch(request: any) {
    return this._manager._patch(request);
  }
  private _delete(request: any) {
    return this._manager._delete(request);
  }

  /**
   * @name List data export destination events
   * @description Returns the 100 most recent delivery events of a destination, newest first: deliveries, errors, pauses and configuration changes.
   *
   * @param `organizationId` - string
   * @param `destinationId` - string
   * @param `query` - DashboardOrganizationsTelemetryExportDestinationsEventsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportDestinationsEventsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    organizationId: string,
    destinationId: string,
    query?: DashboardOrganizationsTelemetryExportDestinationsEventsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportDestinationsEventsListOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/destinations/${encodeURIComponent(destinationId)}/events`;

    let request = {
      path,

      query: query
        ? mapDashboardOrganizationsTelemetryExportDestinationsEventsListQuery.transformTo(
            query
          )
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardOrganizationsTelemetryExportDestinationsEventsListOutput
    );
  }
}
