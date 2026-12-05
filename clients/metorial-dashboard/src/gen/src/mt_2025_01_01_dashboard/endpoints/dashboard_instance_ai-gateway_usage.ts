import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayUsageBreakdownOutput,
  mapDashboardInstanceAiGatewayUsageBreakdownQuery,
  mapDashboardInstanceAiGatewayUsageTimelineOutput,
  mapDashboardInstanceAiGatewayUsageTimelineQuery,
  type DashboardInstanceAiGatewayUsageBreakdownOutput,
  type DashboardInstanceAiGatewayUsageBreakdownQuery,
  type DashboardInstanceAiGatewayUsageTimelineOutput,
  type DashboardInstanceAiGatewayUsageTimelineQuery
} from '../resources';

/**
 * @name AI gateway usage controller
 * @description Requests, tokens, cost and latency of the AI gateway, in total, per group or over time. Built from inference logs, so it covers the configured log retention.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayUsageEndpoint {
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
   * @name Get AI gateway usage breakdown
   * @description Returns usage totals for a range, optionally grouped by a dimension such as model or token. Groups past the limit are summed into other.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayUsageBreakdownQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayUsageBreakdownOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  breakdown(
    instanceId: string,
    query?: DashboardInstanceAiGatewayUsageBreakdownQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayUsageBreakdownOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/usage/breakdown`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayUsageBreakdownQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayUsageBreakdownOutput
    );
  }

  /**
   * @name Get AI gateway usage timeline
   * @description Returns usage in fixed-width buckets aligned to UTC, oldest first, optionally split into series by a dimension. A range can span at most 1500 buckets.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayUsageTimelineQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayUsageTimelineOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  timeline(
    instanceId: string,
    query?: DashboardInstanceAiGatewayUsageTimelineQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayUsageTimelineOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/usage/timeline`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayUsageTimelineQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayUsageTimelineOutput
    );
  }
}
