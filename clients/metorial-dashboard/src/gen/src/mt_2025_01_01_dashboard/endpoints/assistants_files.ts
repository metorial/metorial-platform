import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAssistantsFilesDeleteOutput,
  mapDashboardInstanceAssistantsFilesGetOutput,
  mapDashboardInstanceAssistantsFilesListOutput,
  mapDashboardInstanceAssistantsFilesListQuery,
  type DashboardInstanceAssistantsFilesDeleteOutput,
  type DashboardInstanceAssistantsFilesGetOutput,
  type DashboardInstanceAssistantsFilesListOutput,
  type DashboardInstanceAssistantsFilesListQuery
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialAssistantsFilesEndpoint {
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
   * @name List assistant files
   * @description List the files the assistant keeps for you.
   *
   * @param `assistantId` - string
   * @param `query` - DashboardInstanceAssistantsFilesListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantsFilesListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    assistantId: string,
    query?: DashboardInstanceAssistantsFilesListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantsFilesListOutput> {
    let path = `assistants/${assistantId}/files`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAssistantsFilesListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAssistantsFilesListOutput
    );
  }

  /**
   * @name Get assistant file
   * @description Get a file the assistant keeps for you, including its text content.
   *
   * @param `assistantId` - string
   * @param `assistantFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantsFilesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    assistantId: string,
    assistantFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantsFilesGetOutput> {
    let path = `assistants/${assistantId}/files/${assistantFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAssistantsFilesGetOutput
    );
  }

  /**
   * @name Delete assistant file
   * @description Delete a file the assistant keeps for you.
   *
   * @param `assistantId` - string
   * @param `assistantFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAssistantsFilesDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    assistantId: string,
    assistantFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAssistantsFilesDeleteOutput> {
    let path = `assistants/${assistantId}/files/${assistantFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceAssistantsFilesDeleteOutput
    );
  }
}
