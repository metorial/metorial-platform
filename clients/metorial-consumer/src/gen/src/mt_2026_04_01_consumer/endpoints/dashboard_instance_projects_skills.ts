import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceProjectsSkillsAttachBody,
  mapDashboardInstanceProjectsSkillsAttachOutput,
  mapDashboardInstanceProjectsSkillsDetachOutput,
  mapDashboardInstanceProjectsSkillsListOutput,
  mapDashboardInstanceProjectsSkillsListQuery,
  type DashboardInstanceProjectsSkillsAttachBody,
  type DashboardInstanceProjectsSkillsAttachOutput,
  type DashboardInstanceProjectsSkillsDetachOutput,
  type DashboardInstanceProjectsSkillsListOutput,
  type DashboardInstanceProjectsSkillsListQuery
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceProjectsSkillsEndpoint {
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
   * @name List assistant project skills
   * @description List the skills attached to an assistant project.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `query` - DashboardInstanceProjectsSkillsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsSkillsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    assistantProjectId: string,
    query?: DashboardInstanceProjectsSkillsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsSkillsListOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/skills`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceProjectsSkillsListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceProjectsSkillsListOutput
    );
  }

  /**
   * @name Attach skill to assistant project
   * @description Attach a skill you can read to an assistant project. The assistant can use it in every conversation of the project.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `body` - DashboardInstanceProjectsSkillsAttachBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsSkillsAttachOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  attach(
    instanceId: string,
    assistantProjectId: string,
    body: DashboardInstanceProjectsSkillsAttachBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsSkillsAttachOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/skills`;

    let request = {
      path,
      body: mapDashboardInstanceProjectsSkillsAttachBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceProjectsSkillsAttachOutput
    );
  }

  /**
   * @name Detach skill from assistant project
   * @description Remove a skill from an assistant project.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `assistantProjectSkillId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsSkillsDetachOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  detach(
    instanceId: string,
    assistantProjectId: string,
    assistantProjectSkillId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsSkillsDetachOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/skills/${assistantProjectSkillId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceProjectsSkillsDetachOutput
    );
  }
}
