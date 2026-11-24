import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceSlackLinksCompleteBody,
  mapDashboardInstanceSlackLinksCompleteOutput,
  mapDashboardInstanceSlackLinksDeleteOutput,
  mapDashboardInstanceSlackLinksListOutput,
  mapDashboardInstanceSlackLinksStartBody,
  mapDashboardInstanceSlackLinksStartOutput,
  mapDashboardInstanceSlackLinksUpdateBody,
  mapDashboardInstanceSlackLinksUpdateOutput,
  type DashboardInstanceSlackLinksCompleteBody,
  type DashboardInstanceSlackLinksCompleteOutput,
  type DashboardInstanceSlackLinksDeleteOutput,
  type DashboardInstanceSlackLinksListOutput,
  type DashboardInstanceSlackLinksStartBody,
  type DashboardInstanceSlackLinksStartOutput,
  type DashboardInstanceSlackLinksUpdateBody,
  type DashboardInstanceSlackLinksUpdateOutput
} from '../resources';

/**
 * @name Slack controller
 * @description Connect Slack accounts to Metorial
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceSlackLinksEndpoint {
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
   * @name List Slack connections
   * @description List the Slack accounts you connected to Metorial.
   *
   * @param `instanceId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceSlackLinksListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceSlackLinksListOutput> {
    let path = `dashboard/instances/${instanceId}/slack/links`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceSlackLinksListOutput
    );
  }

  /**
   * @name Start Slack connection
   * @description Start connecting a Slack account. Send the user to the returned URL to sign in with Slack.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceSlackLinksStartBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceSlackLinksStartOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  start(
    instanceId: string,
    body: DashboardInstanceSlackLinksStartBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceSlackLinksStartOutput> {
    let path = `dashboard/instances/${instanceId}/slack/links/start`;

    let request = {
      path,
      body: mapDashboardInstanceSlackLinksStartBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceSlackLinksStartOutput
    );
  }

  /**
   * @name Complete Slack connection
   * @description Finish connecting a Slack account after the user signed in with Slack.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceSlackLinksCompleteBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceSlackLinksCompleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  complete(
    instanceId: string,
    body: DashboardInstanceSlackLinksCompleteBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceSlackLinksCompleteOutput> {
    let path = `dashboard/instances/${instanceId}/slack/links/complete`;

    let request = {
      path,
      body: mapDashboardInstanceSlackLinksCompleteBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceSlackLinksCompleteOutput
    );
  }

  /**
   * @name Update Slack connection
   * @description Update how Metorial behaves for a connected Slack account.
   *
   * @param `instanceId` - string
   * @param `slackLinkId` - string
   * @param `body` - DashboardInstanceSlackLinksUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceSlackLinksUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    slackLinkId: string,
    body: DashboardInstanceSlackLinksUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceSlackLinksUpdateOutput> {
    let path = `dashboard/instances/${instanceId}/slack/links/${slackLinkId}`;

    let request = {
      path,
      body: mapDashboardInstanceSlackLinksUpdateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceSlackLinksUpdateOutput
    );
  }

  /**
   * @name Disconnect Slack account
   * @description Disconnect a Slack account from Metorial.
   *
   * @param `instanceId` - string
   * @param `slackLinkId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceSlackLinksDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    slackLinkId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceSlackLinksDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/slack/links/${slackLinkId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceSlackLinksDeleteOutput
    );
  }
}
