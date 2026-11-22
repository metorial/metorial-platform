import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceConversationsAttachmentsCreateBody,
  mapDashboardInstanceConversationsAttachmentsCreateOutput,
  mapDashboardInstanceConversationsAttachmentsDeleteOutput,
  mapDashboardInstanceConversationsAttachmentsGetOutput,
  mapDashboardInstanceConversationsAttachmentsListOutput,
  mapDashboardInstanceConversationsAttachmentsListQuery,
  type DashboardInstanceConversationsAttachmentsCreateBody,
  type DashboardInstanceConversationsAttachmentsCreateOutput,
  type DashboardInstanceConversationsAttachmentsDeleteOutput,
  type DashboardInstanceConversationsAttachmentsGetOutput,
  type DashboardInstanceConversationsAttachmentsListOutput,
  type DashboardInstanceConversationsAttachmentsListQuery
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceConversationsAttachmentsEndpoint {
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
   * @name List assistant conversation attachments
   * @description List the files attached to an assistant conversation.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `query` - DashboardInstanceConversationsAttachmentsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsAttachmentsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    assistantConversationId: string,
    query?: DashboardInstanceConversationsAttachmentsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsAttachmentsListOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/attachments`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceConversationsAttachmentsListQuery.transformTo(
            query
          )
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceConversationsAttachmentsListOutput
    );
  }

  /**
   * @name Create assistant conversation attachment
   * @description Attach an uploaded file to an assistant conversation. Upload the file with the assistant_attachment purpose first, then add the attachment to a message with an attachment part.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `body` - DashboardInstanceConversationsAttachmentsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsAttachmentsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    assistantConversationId: string,
    body: DashboardInstanceConversationsAttachmentsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsAttachmentsCreateOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/attachments`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsAttachmentsCreateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsAttachmentsCreateOutput
    );
  }

  /**
   * @name Get assistant conversation attachment
   * @description Get an attachment of an assistant conversation, including its content.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantConversationAttachmentId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsAttachmentsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    assistantConversationId: string,
    assistantConversationAttachmentId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsAttachmentsGetOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/attachments/${assistantConversationAttachmentId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceConversationsAttachmentsGetOutput
    );
  }

  /**
   * @name Delete assistant conversation attachment
   * @description Remove an attachment from an assistant conversation.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantConversationAttachmentId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsAttachmentsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    assistantConversationId: string,
    assistantConversationAttachmentId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsAttachmentsDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/attachments/${assistantConversationAttachmentId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceConversationsAttachmentsDeleteOutput
    );
  }
}
