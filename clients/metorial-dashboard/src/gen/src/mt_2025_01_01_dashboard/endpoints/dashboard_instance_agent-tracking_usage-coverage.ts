import { BaseMetorialEndpoint, MetorialEndpointManager } from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAgentTrackingUsageCoverageGetOutput,
  mapDashboardInstanceAgentTrackingUsageCoverageGetQuery,
  type DashboardInstanceAgentTrackingUsageCoverageGetOutput,
  type DashboardInstanceAgentTrackingUsageCoverageGetQuery
} from '../resources';

/**
 * @name Agent Tracking Coverage controller
 * @description Coverage is how many of the members with an AI coding tool detected on their devices by Metorial Desktop also send its usage to agent usage.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAgentTrackingUsageCoverageEndpoint {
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
   * @name Get coverage
   * @description Returns, per AI tool, how many members with it detected sent usage from it in the range, and who sent none. With Hide Individuals on, it returns only counts of large enough groups, over whole UTC days. Results can be up to a minute old.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAgentTrackingUsageCoverageGetQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAgentTrackingUsageCoverageGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    query?: DashboardInstanceAgentTrackingUsageCoverageGetQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAgentTrackingUsageCoverageGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/agent-tracking/usage-coverage`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAgentTrackingUsageCoverageGetQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAgentTrackingUsageCoverageGetOutput
    );
  }
}
