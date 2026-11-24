import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceConversationsQueueCreateBody,
  mapDashboardInstanceConversationsQueueCreateOutput,
  mapDashboardInstanceConversationsQueueDeleteOutput,
  mapDashboardInstanceConversationsQueueListOutput,
  mapDashboardInstanceConversationsQueueSendNowOutput,
  mapDashboardInstanceConversationsQueueUpdateBody,
  mapDashboardInstanceConversationsQueueUpdateOutput,
  type DashboardInstanceConversationsQueueCreateBody,
  type DashboardInstanceConversationsQueueCreateOutput,
  type DashboardInstanceConversationsQueueDeleteOutput,
  type DashboardInstanceConversationsQueueListOutput,
  type DashboardInstanceConversationsQueueSendNowOutput,
  type DashboardInstanceConversationsQueueUpdateBody,
  type DashboardInstanceConversationsQueueUpdateOutput
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceConversationsQueueEndpoint {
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
   * @name List queued messages
   * @description List the messages you queued in a conversation. They are sent in order once the assistant is free.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsQueueListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    assistantConversationId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsQueueListOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/queue`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceConversationsQueueListOutput
    );
  }

  /**
   * @name Queue message
   * @description Queue a message while the assistant is busy. It is sent right away if the assistant is free.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `body` - DashboardInstanceConversationsQueueCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsQueueCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    assistantConversationId: string,
    body: DashboardInstanceConversationsQueueCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsQueueCreateOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/queue`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsQueueCreateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsQueueCreateOutput
    );
  }

  /**
   * @name Update queued message
   * @description Edit a message you queued before it is sent.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantQueuedMessageId` - string
   * @param `body` - DashboardInstanceConversationsQueueUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsQueueUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    assistantConversationId: string,
    assistantQueuedMessageId: string,
    body: DashboardInstanceConversationsQueueUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsQueueUpdateOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/queue/${assistantQueuedMessageId}`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsQueueUpdateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceConversationsQueueUpdateOutput
    );
  }

  /**
   * @name Remove queued message
   * @description Remove a message from the queue.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantQueuedMessageId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsQueueDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    assistantConversationId: string,
    assistantQueuedMessageId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsQueueDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/queue/${assistantQueuedMessageId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceConversationsQueueDeleteOutput
    );
  }

  /**
   * @name Send queued message now
   * @description Move a queued message to the front and send it, stopping the current response or dismissing a pending question.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantQueuedMessageId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsQueueSendNowOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  sendNow(
    instanceId: string,
    assistantConversationId: string,
    assistantQueuedMessageId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsQueueSendNowOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/queue/${assistantQueuedMessageId}/send-now`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsQueueSendNowOutput
    );
  }
}
