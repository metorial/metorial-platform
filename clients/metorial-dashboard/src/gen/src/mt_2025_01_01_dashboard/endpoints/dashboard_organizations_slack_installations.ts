import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardOrganizationsSlackInstallationsCompleteBody,
  mapDashboardOrganizationsSlackInstallationsCompleteOutput,
  mapDashboardOrganizationsSlackInstallationsDeleteOutput,
  mapDashboardOrganizationsSlackInstallationsListOutput,
  mapDashboardOrganizationsSlackInstallationsStartOutput,
  type DashboardOrganizationsSlackInstallationsCompleteBody,
  type DashboardOrganizationsSlackInstallationsCompleteOutput,
  type DashboardOrganizationsSlackInstallationsDeleteOutput,
  type DashboardOrganizationsSlackInstallationsListOutput,
  type DashboardOrganizationsSlackInstallationsStartOutput
} from '../resources';

/**
 * @name Slack installations controller
 * @description Install Metorial in Slack workspaces
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardOrganizationsSlackInstallationsEndpoint {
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
   * @description List the Slack workspaces where Metorial is installed.
   *
   * @param `organizationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsSlackInstallationsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    organizationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsSlackInstallationsListOutput> {
    let path = `dashboard/organizations/${organizationId}/slack/installations`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardOrganizationsSlackInstallationsListOutput
    );
  }

  /**
   * @name Start Slack installation
   * @description Start installing Metorial in a Slack workspace. Send the user to the returned URL.
   *
   * @param `organizationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsSlackInstallationsStartOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  start(
    organizationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsSlackInstallationsStartOutput> {
    let path = `dashboard/organizations/${organizationId}/slack/installations/start`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardOrganizationsSlackInstallationsStartOutput
    );
  }

  /**
   * @name Complete Slack installation
   * @description Finish installing Metorial in Slack after Slack redirected back.
   *
   * @param `organizationId` - string
   * @param `body` - DashboardOrganizationsSlackInstallationsCompleteBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsSlackInstallationsCompleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  complete(
    organizationId: string,
    body: DashboardOrganizationsSlackInstallationsCompleteBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsSlackInstallationsCompleteOutput> {
    let path = `dashboard/organizations/${organizationId}/slack/installations/complete`;

    let request = {
      path,
      body: mapDashboardOrganizationsSlackInstallationsCompleteBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardOrganizationsSlackInstallationsCompleteOutput
    );
  }

  /**
   * @name Disconnect Slack installation
   * @description Disconnect Metorial from a Slack workspace. Everyone in the workspace loses access to it.
   *
   * @param `organizationId` - string
   * @param `slackInstallationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardOrganizationsSlackInstallationsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    organizationId: string,
    slackInstallationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardOrganizationsSlackInstallationsDeleteOutput> {
    let path = `dashboard/organizations/${organizationId}/slack/installations/${slackInstallationId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardOrganizationsSlackInstallationsDeleteOutput
    );
  }
}
