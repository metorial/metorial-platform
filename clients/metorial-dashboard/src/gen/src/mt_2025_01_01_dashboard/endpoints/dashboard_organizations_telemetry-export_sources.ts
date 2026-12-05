import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardOrganizationsTelemetryExportSourcesGetOutput,
  mapDashboardOrganizationsTelemetryExportSourcesListOutput,
  mapDashboardOrganizationsTelemetryExportSourcesUpdateBody,
  mapDashboardOrganizationsTelemetryExportSourcesUpdateOutput,
  type DashboardOrganizationsTelemetryExportSourcesGetOutput,
  type DashboardOrganizationsTelemetryExportSourcesListOutput,
  type DashboardOrganizationsTelemetryExportSourcesUpdateBody,
  type DashboardOrganizationsTelemetryExportSourcesUpdateOutput
} from '../resources';

/**
 * @name Data export source controller
 * @description A data export source is one kind of organization data, such as audit logs, that can be exported. Each organization has one source per kind; turning it on sends its records to the destinations it lists.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardOrganizationsTelemetryExportSourcesEndpoint {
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
   * @name List data export sources
   * @description Returns every kind of data the organization can export and how each is configured.
   *
   * @param `organizationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportSourcesListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    organizationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportSourcesListOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/sources`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardOrganizationsTelemetryExportSourcesListOutput
    );
  }

  /**
   * @name Get data export source
   * @description Returns how one kind of data is exported.
   *
   * @param `organizationId` - string
   * @param `sourceKind` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportSourcesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    organizationId: string,
    sourceKind: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportSourcesGetOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/sources/${encodeURIComponent(sourceKind)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardOrganizationsTelemetryExportSourcesGetOutput
    );
  }

  /**
   * @name Update data export source
   * @description Turns a source on or off, sets its filter and chooses its destinations. A newly added destination receives records from the moment it is added.
   *
   * @param `organizationId` - string
   * @param `sourceKind` - string
   * @param `body` - DashboardOrganizationsTelemetryExportSourcesUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportSourcesUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    organizationId: string,
    sourceKind: string,
    body: DashboardOrganizationsTelemetryExportSourcesUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportSourcesUpdateOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/sources/${encodeURIComponent(sourceKind)}`;

    let request = {
      path,
      body: mapDashboardOrganizationsTelemetryExportSourcesUpdateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardOrganizationsTelemetryExportSourcesUpdateOutput
    );
  }
}
