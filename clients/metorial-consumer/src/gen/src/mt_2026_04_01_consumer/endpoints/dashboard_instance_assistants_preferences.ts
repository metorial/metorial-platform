import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAssistantsPreferencesGetOutput,
  mapDashboardInstanceAssistantsPreferencesUpdateBody,
  mapDashboardInstanceAssistantsPreferencesUpdateOutput,
  type DashboardInstanceAssistantsPreferencesGetOutput,
  type DashboardInstanceAssistantsPreferencesUpdateBody,
  type DashboardInstanceAssistantsPreferencesUpdateOutput
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAssistantsPreferencesEndpoint {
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
   * @name Get assistant preferences
   * @description Get your preferences for an assistant.
   *
   * @param `instanceId` - string
   * @param `assistantId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantsPreferencesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    assistantId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantsPreferencesGetOutput> {
    let path = `dashboard/instances/${instanceId}/assistants/${assistantId}/preferences`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAssistantsPreferencesGetOutput
    );
  }

  /**
   * @name Update assistant preferences
   * @description Update your preferences for an assistant.
   *
   * @param `instanceId` - string
   * @param `assistantId` - string
   * @param `body` - DashboardInstanceAssistantsPreferencesUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantsPreferencesUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    assistantId: string,
    body: DashboardInstanceAssistantsPreferencesUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantsPreferencesUpdateOutput> {
    let path = `dashboard/instances/${instanceId}/assistants/${assistantId}/preferences`;

    let request = {
      path,
      body: mapDashboardInstanceAssistantsPreferencesUpdateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceAssistantsPreferencesUpdateOutput
    );
  }
}
