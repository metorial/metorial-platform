import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardOrganizationsAssistantSlackInstallationsCompleteBody,
  mapDashboardOrganizationsAssistantSlackInstallationsCompleteOutput,
  mapDashboardOrganizationsAssistantSlackInstallationsDeleteOutput,
  mapDashboardOrganizationsAssistantSlackInstallationsListOutput,
  mapDashboardOrganizationsAssistantSlackInstallationsStartOutput,
  type DashboardOrganizationsAssistantSlackInstallationsCompleteBody,
  type DashboardOrganizationsAssistantSlackInstallationsCompleteOutput,
  type DashboardOrganizationsAssistantSlackInstallationsDeleteOutput,
  type DashboardOrganizationsAssistantSlackInstallationsListOutput,
  type DashboardOrganizationsAssistantSlackInstallationsStartOutput
} from '../resources';

/**
 * @name Slack installations controller
 * @description Install the Metorial Agent in Slack workspaces
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardOrganizationsAssistantSlackInstallationsEndpoint {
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
   * @name List Slack installations
   * @description List the Slack workspaces where the Metorial Agent is installed.
   *
   * @param `organizationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsAssistantSlackInstallationsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    organizationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsAssistantSlackInstallationsListOutput> {
    let path = `dashboard/organizations/${organizationId}/assistant-slack/installations`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardOrganizationsAssistantSlackInstallationsListOutput
    );
  }

  /**
   * @name Start Slack installation
   * @description Start installing the Metorial Agent in a Slack workspace. Send the user to the returned URL.
   *
   * @param `organizationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsAssistantSlackInstallationsStartOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  start(
    organizationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsAssistantSlackInstallationsStartOutput> {
    let path = `dashboard/organizations/${organizationId}/assistant-slack/installations/start`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardOrganizationsAssistantSlackInstallationsStartOutput
    );
  }

  /**
   * @name Complete Slack installation
   * @description Finish installing the Metorial Agent after Slack redirected back.
   *
   * @param `organizationId` - string
   * @param `body` - DashboardOrganizationsAssistantSlackInstallationsCompleteBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsAssistantSlackInstallationsCompleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  complete(
    organizationId: string,
    body: DashboardOrganizationsAssistantSlackInstallationsCompleteBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsAssistantSlackInstallationsCompleteOutput> {
    let path = `dashboard/organizations/${organizationId}/assistant-slack/installations/complete`;

    let request = {
      path,
      body: mapDashboardOrganizationsAssistantSlackInstallationsCompleteBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardOrganizationsAssistantSlackInstallationsCompleteOutput
    );
  }

  /**
   * @name Disconnect Slack installation
   * @description Disconnect the Metorial Agent from a Slack workspace. Everyone in the workspace loses access to it.
   *
   * @param `organizationId` - string
   * @param `assistantSlackInstallationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsAssistantSlackInstallationsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    organizationId: string,
    assistantSlackInstallationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsAssistantSlackInstallationsDeleteOutput> {
    let path = `dashboard/organizations/${organizationId}/assistant-slack/installations/${assistantSlackInstallationId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardOrganizationsAssistantSlackInstallationsDeleteOutput
    );
  }
}
