import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAssistantSlackLinksCompleteBody,
  mapDashboardInstanceAssistantSlackLinksCompleteOutput,
  mapDashboardInstanceAssistantSlackLinksDeleteOutput,
  mapDashboardInstanceAssistantSlackLinksListOutput,
  mapDashboardInstanceAssistantSlackLinksStartBody,
  mapDashboardInstanceAssistantSlackLinksStartOutput,
  mapDashboardInstanceAssistantSlackLinksUpdateBody,
  mapDashboardInstanceAssistantSlackLinksUpdateOutput,
  type DashboardInstanceAssistantSlackLinksCompleteBody,
  type DashboardInstanceAssistantSlackLinksCompleteOutput,
  type DashboardInstanceAssistantSlackLinksDeleteOutput,
  type DashboardInstanceAssistantSlackLinksListOutput,
  type DashboardInstanceAssistantSlackLinksStartBody,
  type DashboardInstanceAssistantSlackLinksStartOutput,
  type DashboardInstanceAssistantSlackLinksUpdateBody,
  type DashboardInstanceAssistantSlackLinksUpdateOutput
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAssistantSlackLinksEndpoint {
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
   * @description List the Slack accounts connected to your Metorial Agent.
   *
   * @param `instanceId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantSlackLinksListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantSlackLinksListOutput> {
    let path = `dashboard/instances/${instanceId}/assistant-slack/links`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAssistantSlackLinksListOutput
    );
  }

  /**
   * @name Start Slack connection
   * @description Start connecting a Slack account. Send the user to the returned URL to sign in with Slack.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAssistantSlackLinksStartBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantSlackLinksStartOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  start(
    instanceId: string,
    body: DashboardInstanceAssistantSlackLinksStartBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantSlackLinksStartOutput> {
    let path = `dashboard/instances/${instanceId}/assistant-slack/links/start`;

    let request = {
      path,
      body: mapDashboardInstanceAssistantSlackLinksStartBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAssistantSlackLinksStartOutput
    );
  }

  /**
   * @name Complete Slack connection
   * @description Finish connecting a Slack account after the user signed in with Slack.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAssistantSlackLinksCompleteBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantSlackLinksCompleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  complete(
    instanceId: string,
    body: DashboardInstanceAssistantSlackLinksCompleteBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantSlackLinksCompleteOutput> {
    let path = `dashboard/instances/${instanceId}/assistant-slack/links/complete`;

    let request = {
      path,
      body: mapDashboardInstanceAssistantSlackLinksCompleteBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAssistantSlackLinksCompleteOutput
    );
  }

  /**
   * @name Update Slack connection
   * @description Update how the Metorial Agent behaves for a connected Slack account.
   *
   * @param `instanceId` - string
   * @param `assistantSlackLinkId` - string
   * @param `body` - DashboardInstanceAssistantSlackLinksUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantSlackLinksUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    assistantSlackLinkId: string,
    body: DashboardInstanceAssistantSlackLinksUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantSlackLinksUpdateOutput> {
    let path = `dashboard/instances/${instanceId}/assistant-slack/links/${assistantSlackLinkId}`;

    let request = {
      path,
      body: mapDashboardInstanceAssistantSlackLinksUpdateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceAssistantSlackLinksUpdateOutput
    );
  }

  /**
   * @name Disconnect Slack account
   * @description Disconnect a Slack account from your Metorial Agent.
   *
   * @param `instanceId` - string
   * @param `assistantSlackLinkId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantSlackLinksDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    assistantSlackLinkId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantSlackLinksDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/assistant-slack/links/${assistantSlackLinkId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceAssistantSlackLinksDeleteOutput
    );
  }
}
