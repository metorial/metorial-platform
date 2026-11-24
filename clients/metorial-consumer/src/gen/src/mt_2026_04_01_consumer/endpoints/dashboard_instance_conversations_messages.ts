import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceConversationsMessagesApprovalsBody,
  mapDashboardInstanceConversationsMessagesApprovalsOutput,
  mapDashboardInstanceConversationsMessagesCancelOutput,
  mapDashboardInstanceConversationsMessagesCreateBody,
  mapDashboardInstanceConversationsMessagesCreateOutput,
  mapDashboardInstanceConversationsMessagesGetOutput,
  mapDashboardInstanceConversationsMessagesHandoffResponsesBody,
  mapDashboardInstanceConversationsMessagesHandoffResponsesOutput,
  mapDashboardInstanceConversationsMessagesListOutput,
  mapDashboardInstanceConversationsMessagesListQuery,
  mapDashboardInstanceConversationsMessagesQuestionAnswersBody,
  mapDashboardInstanceConversationsMessagesQuestionAnswersOutput,
  mapDashboardInstanceConversationsMessagesRegenerateBody,
  mapDashboardInstanceConversationsMessagesRegenerateOutput,
  type DashboardInstanceConversationsMessagesApprovalsBody,
  type DashboardInstanceConversationsMessagesApprovalsOutput,
  type DashboardInstanceConversationsMessagesCancelOutput,
  type DashboardInstanceConversationsMessagesCreateBody,
  type DashboardInstanceConversationsMessagesCreateOutput,
  type DashboardInstanceConversationsMessagesGetOutput,
  type DashboardInstanceConversationsMessagesHandoffResponsesBody,
  type DashboardInstanceConversationsMessagesHandoffResponsesOutput,
  type DashboardInstanceConversationsMessagesListOutput,
  type DashboardInstanceConversationsMessagesListQuery,
  type DashboardInstanceConversationsMessagesQuestionAnswersBody,
  type DashboardInstanceConversationsMessagesQuestionAnswersOutput,
  type DashboardInstanceConversationsMessagesRegenerateBody,
  type DashboardInstanceConversationsMessagesRegenerateOutput
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceConversationsMessagesEndpoint {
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
   * @name List assistant messages
   * @description List messages in a specific assistant conversation.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `query` - DashboardInstanceConversationsMessagesListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    assistantConversationId: string,
    query?: DashboardInstanceConversationsMessagesListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesListOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceConversationsMessagesListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceConversationsMessagesListOutput
    );
  }

  /**
   * @name Create assistant message
   * @description Create a user message and assistant request in a specific conversation.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `body` - DashboardInstanceConversationsMessagesCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    assistantConversationId: string,
    body: DashboardInstanceConversationsMessagesCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesCreateOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsMessagesCreateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsMessagesCreateOutput
    );
  }

  /**
   * @name Get assistant message
   * @description Get a specific assistant message.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantMessageId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    assistantConversationId: string,
    assistantMessageId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesGetOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages/${assistantMessageId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceConversationsMessagesGetOutput
    );
  }

  /**
   * @name Respond to assistant handoffs
   * @description Submit one or more client handoff tool responses for a waiting message.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantMessageId` - string
   * @param `body` - DashboardInstanceConversationsMessagesHandoffResponsesBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesHandoffResponsesOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  handoffResponses(
    instanceId: string,
    assistantConversationId: string,
    assistantMessageId: string,
    body: DashboardInstanceConversationsMessagesHandoffResponsesBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesHandoffResponsesOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages/${assistantMessageId}/handoff-responses`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsMessagesHandoffResponsesBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsMessagesHandoffResponsesOutput
    );
  }

  /**
   * @name Respond to assistant approvals
   * @description Approve or deny one or more actions the assistant is waiting to take. Remembering a choice only applies to actions that change something, never to destructive ones.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantMessageId` - string
   * @param `body` - DashboardInstanceConversationsMessagesApprovalsBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesApprovalsOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  approvals(
    instanceId: string,
    assistantConversationId: string,
    assistantMessageId: string,
    body: DashboardInstanceConversationsMessagesApprovalsBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesApprovalsOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages/${assistantMessageId}/approvals`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsMessagesApprovalsBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsMessagesApprovalsOutput
    );
  }

  /**
   * @name Answer assistant questions
   * @description Answer the questions an assistant asked. The assistant continues once every question is answered or skipped.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantMessageId` - string
   * @param `body` - DashboardInstanceConversationsMessagesQuestionAnswersBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesQuestionAnswersOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  questionAnswers(
    instanceId: string,
    assistantConversationId: string,
    assistantMessageId: string,
    body: DashboardInstanceConversationsMessagesQuestionAnswersBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesQuestionAnswersOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages/${assistantMessageId}/question-answers`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsMessagesQuestionAnswersBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsMessagesQuestionAnswersOutput
    );
  }

  /**
   * @name Cancel assistant message
   * @description Stop the assistant request that belongs to a message. Work the assistant already finished is kept.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantMessageId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesCancelOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  cancel(
    instanceId: string,
    assistantConversationId: string,
    assistantMessageId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesCancelOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages/${assistantMessageId}/cancel`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsMessagesCancelOutput
    );
  }

  /**
   * @name Regenerate assistant message
   * @description Create a new reply to the same user message. Returns the user message, whose latest request tracks the new reply.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantMessageId` - string
   * @param `body` - DashboardInstanceConversationsMessagesRegenerateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesRegenerateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  regenerate(
    instanceId: string,
    assistantConversationId: string,
    assistantMessageId: string,
    body: DashboardInstanceConversationsMessagesRegenerateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesRegenerateOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages/${assistantMessageId}/regenerate`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsMessagesRegenerateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsMessagesRegenerateOutput
    );
  }
}
