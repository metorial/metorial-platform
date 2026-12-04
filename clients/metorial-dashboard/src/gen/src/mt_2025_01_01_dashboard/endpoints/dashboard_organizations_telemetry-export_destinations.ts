import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardOrganizationsTelemetryExportDestinationsCreateBody,
  mapDashboardOrganizationsTelemetryExportDestinationsCreateOutput,
  mapDashboardOrganizationsTelemetryExportDestinationsDeleteOutput,
  mapDashboardOrganizationsTelemetryExportDestinationsGetOutput,
  mapDashboardOrganizationsTelemetryExportDestinationsListOutput,
  mapDashboardOrganizationsTelemetryExportDestinationsResumeOutput,
  mapDashboardOrganizationsTelemetryExportDestinationsTestOutput,
  mapDashboardOrganizationsTelemetryExportDestinationsUpdateBody,
  mapDashboardOrganizationsTelemetryExportDestinationsUpdateOutput,
  type DashboardOrganizationsTelemetryExportDestinationsCreateBody,
  type DashboardOrganizationsTelemetryExportDestinationsCreateOutput,
  type DashboardOrganizationsTelemetryExportDestinationsDeleteOutput,
  type DashboardOrganizationsTelemetryExportDestinationsGetOutput,
  type DashboardOrganizationsTelemetryExportDestinationsListOutput,
  type DashboardOrganizationsTelemetryExportDestinationsResumeOutput,
  type DashboardOrganizationsTelemetryExportDestinationsTestOutput,
  type DashboardOrganizationsTelemetryExportDestinationsUpdateBody,
  type DashboardOrganizationsTelemetryExportDestinationsUpdateOutput
} from '../resources';

/**
 * @name Data export destination controller
 * @description A data export destination is an external tool, such as Datadog or Splunk, that receives organization data. Sources choose which destinations they export to.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardOrganizationsTelemetryExportDestinationsEndpoint {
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
   * @name List data export destinations
   * @description Returns the organization's data export destinations.
   *
   * @param `organizationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportDestinationsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    organizationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportDestinationsListOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/destinations`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardOrganizationsTelemetryExportDestinationsListOutput
    );
  }

  /**
   * @name Get data export destination
   * @description Returns a data export destination.
   *
   * @param `organizationId` - string
   * @param `destinationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportDestinationsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    organizationId: string,
    destinationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportDestinationsGetOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/destinations/${encodeURIComponent(destinationId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardOrganizationsTelemetryExportDestinationsGetOutput
    );
  }

  /**
   * @name Create data export destination
   * @description Creates a data export destination. It receives data once a source exports to it.
   *
   * @param `organizationId` - string
   * @param `body` - DashboardOrganizationsTelemetryExportDestinationsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportDestinationsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    organizationId: string,
    body: DashboardOrganizationsTelemetryExportDestinationsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportDestinationsCreateOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/destinations`;

    let request = {
      path,
      body: mapDashboardOrganizationsTelemetryExportDestinationsCreateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardOrganizationsTelemetryExportDestinationsCreateOutput
    );
  }

  /**
   * @name Update data export destination
   * @description Updates a data export destination. Config keys you send replace the stored ones; keys you leave out keep their value.
   *
   * @param `organizationId` - string
   * @param `destinationId` - string
   * @param `body` - DashboardOrganizationsTelemetryExportDestinationsUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportDestinationsUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    organizationId: string,
    destinationId: string,
    body: DashboardOrganizationsTelemetryExportDestinationsUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportDestinationsUpdateOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/destinations/${encodeURIComponent(destinationId)}`;

    let request = {
      path,
      body: mapDashboardOrganizationsTelemetryExportDestinationsUpdateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardOrganizationsTelemetryExportDestinationsUpdateOutput
    );
  }

  /**
   * @name Delete data export destination
   * @description Deletes a data export destination and removes it from every source. Data that was not delivered yet is dropped.
   *
   * @param `organizationId` - string
   * @param `destinationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportDestinationsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    organizationId: string,
    destinationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportDestinationsDeleteOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/destinations/${encodeURIComponent(destinationId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardOrganizationsTelemetryExportDestinationsDeleteOutput
    );
  }

  /**
   * @name Resume data export destination
   * @description Resumes delivery to a destination that was paused after repeated errors. Delivery continues from where it stopped.
   *
   * @param `organizationId` - string
   * @param `destinationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportDestinationsResumeOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  resume(
    organizationId: string,
    destinationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportDestinationsResumeOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/destinations/${encodeURIComponent(destinationId)}/resume`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardOrganizationsTelemetryExportDestinationsResumeOutput
    );
  }

  /**
   * @name Test data export destination
   * @description Sends a test record to the destination and reports whether the provider accepted it.
   *
   * @param `organizationId` - string
   * @param `destinationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsTelemetryExportDestinationsTestOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  test(
    organizationId: string,
    destinationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsTelemetryExportDestinationsTestOutput> {
    let path = `dashboard/organizations/${encodeURIComponent(organizationId)}/telemetry-export/destinations/${encodeURIComponent(destinationId)}/test`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardOrganizationsTelemetryExportDestinationsTestOutput
    );
  }
}
