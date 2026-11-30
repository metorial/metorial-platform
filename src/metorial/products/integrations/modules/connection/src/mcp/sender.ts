import { Cases } from '@lowerdeck/case';
import {
  badRequestError,
  internalServerError,
  isServiceError,
  ServiceError
} from '@lowerdeck/error';
import { generatePlainId } from '@lowerdeck/id';
import { getSentry } from '@lowerdeck/sentry';
import {
  checkResourceAccessManager,
  conduitResultToMcpMessage,
  markdownList,
  mcpValidate
} from '@metorial-subspace/connection-utils';
import {
  db,
  messageTranslator,
  type SessionConnectionMcpConnectionTransport,
  type SessionMessage
} from '@metorial-subspace/db';
import {
  applySessionProviderNameTemplate,
  parseNameFromSessionProviderTemplates
} from '@metorial-subspace/module-session';
import { Fabric, type FabricEvents } from '@metorial/fabric';
import {
  type CallToolRequest,
  CallToolRequestSchema,
  type GetPromptRequest,
  GetPromptRequestSchema,
  type InitializedNotification,
  InitializedNotificationSchema,
  type InitializeRequest,
  InitializeRequestSchema,
  type InitializeResult,
  type JSONRPCErrorResponse,
  type JSONRPCMessage,
  type JSONRPCRequest,
  type JSONRPCResponse,
  ListPromptsRequestSchema,
  type ListPromptsResult,
  type ListResourcesRequest,
  ListResourcesRequestSchema,
  type ListResourcesResult,
  ListResourceTemplatesRequestSchema,
  type ListResourceTemplatesResult,
  ListToolsRequestSchema,
  type ListToolsResult,
  type ReadResourceRequest,
  ReadResourceRequestSchema,
  type Resource
} from '@modelcontextprotocol/sdk/types.js';
import { uniqBy } from 'lodash';
import { PING_MESSAGE_ID_PREFIX } from '../const';
import { type ClientCall, readClientCall, stripCodexTurnMetadata } from '../lib/clientCall';
import { mcpOutputSchemaNormalizer } from '../lib/mcpOutputSchemaNormalizer';
import { isSkillResourceUri, SKILLS_EXTENSION_ID } from '../lib/requestSkills';
import { providerToolPresenter } from '../presenter';
import { completeMessage } from '../shared/completeMessage';
import { injectToolCallOperationIntoInputSchema } from '../shared/toolCallOperation';
import { TOOL_CALL_PAYLOAD_TOO_LARGE_CODE } from '../shared/toolCallTransfer';
import { upsertParticipant } from '../shared/upsertParticipant';
import {
  getMcpProgressToken,
  type McpControlMessageHandler,
  type McpProgressToken
} from './control';
import type { McpManager } from './manager';
import { modernMethodNotFound } from './modern/results';
import {
  handleSkillsRequest,
  isSkillMethod,
  listSkillResources,
  readSkillResource
} from './skills';
import {
  MODERN_ERROR_CODES,
  MODERN_REMOVED_METHODS,
  type ModernServerInfo,
  SUPPORTED_SESSIONLESS_VERSIONS
} from './modern/types';

// The idle sweeps expire after 2 minutes, so activity written at most every 30 s stays well clear.
let PING_ACTIVITY_WRITE_INTERVAL_MS = 30_000;

let Sentry = getSentry();

let SERVER_CAPABILITIES = {
  tools: {},
  prompts: {},
  resources: {}
};

let SKILLS_RESOURCE_CURSOR_ID = 'metorial:skills';

type ID = string | number;

export type HandleResponseOpts = { waitForResponse: boolean };

export class McpSender {
  constructor(
    private readonly mcpTransport: SessionConnectionMcpConnectionTransport,
    private readonly manager: McpManager,
    private readonly control: McpControlMessageHandler
  ) {}

  get session() {
    return this.manager.session;
  }

  get connection() {
    return this.manager.connection;
  }

  get tenant() {
    return this.manager.tenant;
  }

  private get isModern() {
    return this.mcpTransport === 'sessionless';
  }

  private encodeResourceCursor(d: { providerId: string; cursor?: string }) {
    return Buffer.from(JSON.stringify(d)).toString('base64url');
  }

  private decodeResourceCursor(cursor: string) {
    try {
      let decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
      if (typeof decoded?.providerId !== 'string' || !decoded.providerId.trim()) {
        return null;
      }

      return {
        providerId: decoded.providerId,
        cursor:
          typeof decoded.cursor === 'string' && decoded.cursor.trim()
            ? decoded.cursor
            : undefined
      };
    } catch {
      return null;
    }
  }

  private async withProgressNotification<T>(
    msg: JSONRPCMessage,
    run: () => Promise<T>,
    getMessage: (progressToken: McpProgressToken) => string | undefined
  ) {
    let progressToken = getMcpProgressToken(msg);
    if (progressToken === null) {
      return await run();
    }

    let notifier = this.control.startProgressNotifier({
      progressToken,
      message: getMessage(progressToken)
    });

    try {
      let result = await run();

      let backgroundPromise =
        result &&
        typeof result === 'object' &&
        'processingPromise' in (result as object) &&
        (result as { processingPromise?: Promise<void> }).processingPromise
          ? (result as { processingPromise?: Promise<void> }).processingPromise
          : undefined;

      if (backgroundPromise) {
        backgroundPromise.finally(() => {
          notifier.stop();
        });
        return result;
      }

      notifier.stop();
      return result;
    } catch (err) {
      notifier.stop();
      throw err;
    }
  }

  async handleMessage(incomingMsg: JSONRPCMessage, opts: HandleResponseOpts) {
    let clientCall = readClientCall({
      message: incomingMsg,
      clientName: this.connection?.mcpData?.clientInfo?.name
    });
    let msg = stripCodexTurnMetadata(incomingMsg);

    let method = 'method' in msg ? msg.method : undefined;
    let id = 'id' in msg ? msg.id : undefined;

    try {
      let res = await this.handleMessageInternal(msg, opts, clientCall);
      if (!res || (!res.mcp && !res.store)) return null;

      let broadcastMessage = 'message' in res && res.message ? res.message : null;
      let storedMessage =
        'storedMessage' in res && res.storedMessage ? res.storedMessage : null;

      let message = broadcastMessage ?? storedMessage;
      let isBroadcastBySender = !!broadcastMessage;

      if (res.store && !message) {
        let senderParticipant =
          this.connection?.participant ??
          (await upsertParticipant({
            session: this.session,
            from: { type: 'unknown' }
          }));
        let responderParticipant = await upsertParticipant({
          session: this.session,
          from: { type: 'system' }
        });

        message = await this.manager.createMessage({
          status: res.mcp && 'error' in res.mcp ? 'failed' : 'succeeded',
          type: 'mcp_control',
          source: 'client',
          isProductive: true,

          senderParticipant,
          responderParticipant,

          input: await this.getStoredInput(msg),
          output: res.mcp ? { type: 'mcp', data: res.mcp } : undefined,

          methodOrToolKey: method,
          clientMcpId: id ?? null,
          transport: 'mcp'
        });
      }

      if (!isBroadcastBySender && res.mcp) {
        await this.control.sendControlMessage({
          type: 'mcp_control_message',
          conduit: {
            message,
            status: 'error' in res.mcp ? 'failed' : 'succeeded',
            output: { type: 'mcp', data: res.mcp },
            completedAt: message?.completedAt ?? null
          },
          channel: 'targeted_response'
        });
      }

      if (res.mcp == null) return null;

      return {
        message,
        mcp: res.mcp
      };
    } catch (e) {
      if (process.env.NODE_ENV !== 'production') {
        console.error('Error handling MCP message:', e);
      }

      if (!isServiceError(e)) {
        Sentry.captureException(e);
      }

      let error = isServiceError(e)
        ? e
        : internalServerError({ message: 'Internal server error processing MCP message' });

      let senderParticipant =
        this.connection?.participant ??
        (await upsertParticipant({
          session: this.session,
          from: { type: 'unknown' }
        }));
      let responderParticipant = await upsertParticipant({
        session: this.session,
        from: { type: 'system' }
      });

      let message = await this.manager.createMessage({
        status: 'failed',
        type: 'unknown',
        source: 'client',
        isProductive: true,
        failureReason: 'system_error',

        senderParticipant,
        responderParticipant,

        input: await this.getStoredInput(msg),
        output: error.data._mcpError
          ? {
              type: 'mcp',
              data: {
                jsonrpc: '2.0',
                id,
                error: error.data._mcpError
              } satisfies JSONRPCErrorResponse
            }
          : { type: 'error', data: error.toResponse() },

        methodOrToolKey: method,
        clientMcpId: id,
        transport: 'mcp'
      });

      await this.control.sendControlMessage({
        type: 'mcp_control_message',
        conduit: {
          message:
            error.data.code === TOOL_CALL_PAYLOAD_TOO_LARGE_CODE
              ? { ...message, input: null }
              : message,
          status: message.status,
          output: message.output,
          completedAt: message.completedAt
        },
        channel: 'targeted_response'
      });

      return {
        message,
        mcp: await conduitResultToMcpMessage({
          message,
          output: message.output,
          status: message.status,
          completedAt: message.completedAt
        })
      };
    }
  }

  private async getStoredInput(msg: JSONRPCMessage) {
    let input = { type: 'mcp' as const, data: msg };
    if (!('method' in msg) || msg.method !== 'tools/call') return input;

    let toolName = msg.params?.name;
    if (typeof toolName !== 'string') {
      return { ...input, data: { ...msg, params: { redacted: true } } };
    }

    if (!(await this.manager.shouldRedactStoredToolInput(toolName))) return input;

    return {
      ...input,
      data: { ...msg, params: { name: toolName, redacted: true } }
    };
  }

  private async handleMessageInternal(
    msg: JSONRPCMessage,
    opts: HandleResponseOpts,
    clientCall: ClientCall | null
  ) {
    let method = 'method' in msg ? msg.method : null;
    let id = 'id' in msg ? msg.id : null;

    if (method === 'ping' && id !== undefined && id !== null)
      return this.handlePingRequest(id);
    if (typeof id === 'string' && id.startsWith(PING_MESSAGE_ID_PREFIX))
      return this.handlePingResponse(id);

    if (!method) {
      if (id === undefined || id === null) return;

      let message = await db.sessionMessage.findFirst({
        where: {
          sessionOid: this.session.oid,
          providerMcpId: id.toString(),
          source: 'provider',
          status: 'waiting_for_response'
        }
      });
      if (!message) return;

      await this.manager.sendMcpMessageToProvider({ message, mcpMessage: msg });

      return { store: false, mcp: null };
    }

    if (id === undefined || id === null || method.startsWith('notifications/')) {
      if (method === 'notifications/initialized') {
        let initNotification = mcpValidate(id, InitializedNotificationSchema, msg);
        if (!initNotification.success) return { mcp: initNotification.error, store: false };
        return this.handleInitializedMessage(initNotification.data);
      }

      // TODO: handle notification for mcp-compatible backends
      // -> send to all backends that support it
      return;
    }

    if (this.isModern && MODERN_REMOVED_METHODS.has(method)) {
      return { store: false, mcp: modernMethodNotFound(id) };
    }

    if (
      this.session.isInternal &&
      (method.startsWith('prompts/') || method.startsWith('resources/'))
    ) {
      return {
        store: false,
        mcp: {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32601,
            message: 'Method not found'
          }
        } satisfies JSONRPCErrorResponse
      };
    }

    if (this.isModern && method === 'server/discover') {
      return this.handleDiscoverMessage(id);
    }

    if (isSkillMethod(method)) {
      let skills = await this.manager.getRequestSkills();
      let response = await handleSkillsRequest({
        skills,
        id,
        method,
        params: (msg as JSONRPCRequest).params
      });

      if (skills) await this.fireSkillRequested(method, !('error' in response));

      return { store: false, mcp: response };
    }

    switch (method) {
      case 'initialize': {
        let initMessage = mcpValidate(id, InitializeRequestSchema, msg);
        if (!initMessage.success) return { mcp: initMessage.error, store: true };
        return this.handleInitMessage(id, initMessage.data);
      }

      case 'tools/list': {
        let toolList = mcpValidate(id, ListToolsRequestSchema, msg);
        if (!toolList.success) return { mcp: toolList.error, store: true };
        return this.handleToolListMessage(id);
      }

      case 'tools/call': {
        let toolCall = mcpValidate(id, CallToolRequestSchema, msg);
        if (!toolCall.success) return { mcp: toolCall.error, store: true };
        return this.handleToolCallMessage(id, { ...toolCall.data, id }, opts, clientCall);
      }

      case 'prompts/list': {
        let promptList = mcpValidate(id, ListPromptsRequestSchema, msg);
        if (!promptList.success) return { mcp: promptList.error, store: true };
        return this.handlePromptListMessage(id);
      }

      case 'prompts/get': {
        let promptGet = mcpValidate(id, GetPromptRequestSchema, msg);
        if (!promptGet.success) return { mcp: promptGet.error, store: true };
        return this.handlePromptGetMessage(id, { ...promptGet.data, id }, opts);
      }

      case 'resources/templates/list': {
        let resourceTemplateList = mcpValidate(id, ListResourceTemplatesRequestSchema, msg);
        if (!resourceTemplateList.success)
          return { mcp: resourceTemplateList.error, store: true };
        return this.handleResourceTemplatesListMessage(id);
      }

      case 'resources/list': {
        let resourceTemplateList = mcpValidate(id, ListResourcesRequestSchema, msg);
        if (!resourceTemplateList.success)
          return { mcp: resourceTemplateList.error, store: true };
        return this.handleResourcesListMessage(
          id,
          resourceTemplateList.data.params ?? {},
          resourceTemplateList.data
        );
      }

      case 'resources/read': {
        let resourceTemplateRead = mcpValidate(id, ReadResourceRequestSchema, msg);
        if (!resourceTemplateRead.success)
          return { mcp: resourceTemplateRead.error, store: true };

        return this.handleResourceReadMessage(id, {
          request: resourceTemplateRead.data,
          ...resourceTemplateRead.data.params,
          waitForResponse: opts.waitForResponse
        });
      }
    }

    return {
      store: false,
      mcp: {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32601,
          message: 'Method not found'
        }
      } satisfies JSONRPCErrorResponse
    };
  }

  private async handlePingRequest(id: ID) {
    return {
      store: false,
      mcp: { jsonrpc: '2.0', id, result: {} } satisfies JSONRPCResponse
    };
  }

  private async handlePingResponse(_id: ID) {
    let now = new Date();
    let staleBefore = new Date(now.getTime() - PING_ACTIVITY_WRITE_INTERVAL_MS);
    let isStale = { OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: staleBefore } }] };

    await Promise.all([
      this.connection
        ? db.sessionConnection.updateMany({
            where: { oid: this.connection.oid, ...isStale },
            data: { lastPingAt: now, lastActiveAt: now }
          })
        : undefined,

      db.session.updateMany({
        where: { oid: this.session.oid, ...isStale },
        data: { lastActiveAt: now }
      })
    ]);

    await this.control.sendControlMessage({
      type: 'ping_received'
    });

    return { store: false, mcp: null };
  }

  private async handleToolListMessage(id: ID) {
    let allTools = await this.manager.listTools();

    let mcpTools = allTools.tools.filter(
      t =>
        t.value.mcpToolType.type === 'tool.callable' || t.value.mcpToolType.type === 'mcp.tool'
    );

    let isMetorialExplorer = this.connection?.participant?.name === 'Metorial Explorer';
    let collectOperationDescriptionForToolCalls =
      this.tenant.collectOperationDescriptionForToolCalls && !isMetorialExplorer;

    return {
      store: true,
      mcp: {
        jsonrpc: '2.0',
        id,
        result: {
          tools: mcpTools.map(t => {
            let presented = providerToolPresenter(t);
            let mcp = t.value.mcpToolType.type === 'mcp.tool' ? t.value.mcpToolType : null;

            return {
              name: presented.key,
              title: presented.title ?? presented.name,

              inputSchema: collectOperationDescriptionForToolCalls
                ? (injectToolCallOperationIntoInputSchema(presented.inputJsonSchema) as any)
                : presented.inputJsonSchema,

              outputSchema: isMetorialExplorer
                ? undefined
                : presented.outputJsonSchema?.type === 'object'
                  ? (mcpOutputSchemaNormalizer(presented.outputJsonSchema, {
                      isRoot: true
                    }) as any)
                  : undefined,

              icons: mcp?.icons,
              execution: mcp?.execution,

              description:
                [
                  presented.description,
                  markdownList('Constraints', presented.constraints),
                  markdownList('Instructions', presented.instructions)
                ]
                  .filter(Boolean)
                  .join('\n\n')
                  .trim() || undefined,

              annotations: mcp?.annotations ?? {
                readOnlyHint: presented.tags?.readOnly,
                destructiveHint: presented.tags?.destructive
              }
            };
          })
        } satisfies ListToolsResult
      } satisfies JSONRPCResponse
    };
  }

  private async handlePromptListMessage(id: ID) {
    let allTools = await this.manager.listToolsIncludingInternal();

    let mcpPrompts = allTools.tools.filter(t => t.value.mcpToolType.type === 'mcp.prompt');

    return {
      store: true,
      mcp: {
        jsonrpc: '2.0',
        id,
        result: {
          prompts: mcpPrompts.map(t => {
            let presented = providerToolPresenter(t);
            let mcp = t.value.mcpToolType.type === 'mcp.prompt' ? t.value.mcpToolType : null;

            return {
              name: presented.key,
              title: presented.title ?? presented.name,
              description: presented.description || undefined,
              arguments: mcp?.arguments,
              icons: mcp?.icons
            };
          })
        } satisfies ListPromptsResult
      } satisfies JSONRPCResponse
    };
  }

  private async handleResourceTemplatesListMessage(id: ID) {
    let allTools = await this.manager.listToolsIncludingInternal();

    let mcpResourceTemplates = allTools.tools.filter(
      t => t.value.mcpToolType.type === 'mcp.resource_template'
    );

    return {
      store: true,
      mcp: {
        jsonrpc: '2.0',
        id,
        result: {
          resourceTemplates: mcpResourceTemplates.map(t => {
            let presented = providerToolPresenter(t);
            let mcp =
              t.value.mcpToolType.type === 'mcp.resource_template'
                ? t.value.mcpToolType
                : null;

            return {
              name: presented.name,
              title: presented.title,
              description: presented.description || undefined,
              mimeType: mcp?.mimeType,
              uriTemplate: applySessionProviderNameTemplate(
                t.sessionProvider.nameTemplate!,
                mcp?.uriTemplate ?? ''
              ),
              icons: mcp?.icons
            };
          })
        } satisfies ListResourceTemplatesResult
      } satisfies JSONRPCResponse
    };
  }

  private async handleResourcesListMessage(
    id: ID,
    opts: { cursor?: string },
    mcpMessage: JSONRPCMessage & ListResourcesRequest
  ) {
    let skillsPage = await this.collectSkillsResourcePage(id, opts);
    if (skillsPage) return { store: false, mcp: skillsPage };

    if (!this.connection) {
      throw new ServiceError(
        badRequestError({
          message: 'Cannot list resources without an active connection'
        })
      );
    }

    let message = await this.manager.createMessage({
      status: 'waiting_for_response',
      type: 'mcp_message',
      source: 'client',
      input: { type: 'mcp', data: mcpMessage },
      senderParticipant: this.connection?.participant!,
      clientMcpId: id,
      transport: 'mcp',
      isProductive: true
    });

    let responderParticipant = await upsertParticipant({
      session: this.session,
      from: { type: 'system' }
    });

    try {
      let response = await this.collectResources(id, opts, mcpMessage, message);
      let isError = 'error' in response;

      let completedMessage = await completeMessage(
        { messageId: message.id },
        {
          status: isError ? 'failed' : 'succeeded',
          output: { type: 'mcp', data: response },
          responderParticipant
        }
      );

      return { store: true, storedMessage: completedMessage, mcp: response };
    } catch (e) {
      if (!isServiceError(e)) Sentry.captureException(e);

      let error = isServiceError(e)
        ? e
        : internalServerError({ message: 'Internal server error listing resources' });

      let completedMessage = await completeMessage(
        { messageId: message.id },
        {
          status: 'failed',
          failureReason: 'system_error',
          output: { type: 'error', data: error.toResponse() },
          responderParticipant
        }
      );

      return {
        store: true,
        storedMessage: completedMessage,
        mcp: await conduitResultToMcpMessage({
          message: completedMessage,
          output: completedMessage.output,
          status: completedMessage.status,
          completedAt: completedMessage.completedAt
        })
      };
    }
  }

  private async collectResources(
    id: ID,
    opts: { cursor?: string },
    mcpMessage: JSONRPCMessage & ListResourcesRequest,
    parentMessage: SessionMessage
  ): Promise<JSONRPCResponse | JSONRPCErrorResponse> {
    let resourceListTools = await this.listResourceListTools();

    let internalCursor: string | undefined;

    if (opts?.cursor) {
      let decodedCursor = this.decodeResourceCursor(opts.cursor);
      if (!decodedCursor) {
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32000,
            message: 'Invalid cursor'
          }
        } satisfies JSONRPCErrorResponse;
      }

      let firstToolIndex = resourceListTools.findIndex(
        t => t.sessionProvider.id === decodedCursor.providerId
      );
      if (firstToolIndex < 0) {
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32000,
            message: `Invalid cursor: provider "${decodedCursor.providerId}" not found`
          }
        } satisfies JSONRPCErrorResponse;
      }

      let remainingTools = resourceListTools.slice(firstToolIndex); // Include the found tool
      resourceListTools = remainingTools;

      internalCursor = decodedCursor.cursor;
    }

    if (!resourceListTools.length) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          resources: []
        } satisfies ListResourcesResult
      } satisfies JSONRPCResponse;
    }

    let resources: Resource[] = [];

    let i = 0;
    while (resources.length < 50 && resourceListTools.length) {
      if (i++ > 100) break; // Safety break to avoid infinite loops

      let tool = resourceListTools[0]!;
      let checkResourceAccess = checkResourceAccessManager(tool.sessionProvider);

      let toolResources = await this.manager.callTool({
        toolId: tool.key,
        input: {
          type: 'mcp',
          data: {
            method: 'resources/list',
            jsonrpc: '2.0',
            id: generatePlainId(10),
            params: {
              cursor: internalCursor,
              _meta: mcpMessage.params?._meta
            }
          } satisfies JSONRPCRequest & ListResourcesRequest
        },
        waitForResponse: true,
        transport: 'system',
        parentMessage
      });

      if (
        !toolResources.output ||
        toolResources.output.type !== 'mcp' ||
        toolResources.status === 'failed'
      ) {
        let out: any = toolResources.output
          ? await messageTranslator.outputToMcpBasic(
              toolResources.output,
              toolResources.message
            )
          : null;

        return {
          jsonrpc: '2.0',
          id,
          error: out?.error ?? {
            code: -32000,
            message: 'Failed to retrieve resources'
          }
        } satisfies JSONRPCErrorResponse;
      }

      let res = toolResources.output.data as JSONRPCResponse & { result: ListResourcesResult };

      try {
        let newResources = (res?.result?.resources ?? [])
          .filter(resource => checkResourceAccess(resource.uri).allowed)
          .map(resource => ({
            ...resource,
            uri: applySessionProviderNameTemplate(
              tool.sessionProvider.nameTemplate!,
              resource.uri
            )
          }));

        resources.push(...newResources);
      } catch (e) {}

      if (!res?.result?.resources?.length || !res?.result?.nextCursor) {
        resourceListTools.shift();
        internalCursor = undefined;
      } else {
        internalCursor = res.result.nextCursor;
      }
    }

    let nextCursor =
      resourceListTools.length > 0
        ? this.encodeResourceCursor({
            providerId: resourceListTools[0]!.sessionProvider.id,
            cursor: internalCursor
          })
        : undefined;

    return {
      jsonrpc: '2.0',
      id,
      result: { resources, nextCursor } satisfies ListResourcesResult
    } satisfies JSONRPCResponse;
  }

  private async listResourceListTools() {
    let allTools = await this.manager.listToolsIncludingInternalAndNonAllowed();

    return uniqBy(
      allTools.tools.filter(t => t.value.mcpToolType.type === 'mcp.resources_list'),
      t => t.sessionProvider.id
    );
  }

  private async collectSkillsResourcePage(id: ID, opts: { cursor?: string }) {
    let skills = await this.manager.getRequestSkills();
    if (!skills) return null;

    let decodedCursor = opts.cursor ? this.decodeResourceCursor(opts.cursor) : null;
    if (opts.cursor && decodedCursor?.providerId !== SKILLS_RESOURCE_CURSOR_ID) return null;

    let firstProviderId = (await this.listResourceListTools())[0]?.sessionProvider.id;

    return await listSkillResources({
      skills,
      id,
      cursor: decodedCursor?.cursor,
      encodeNextCursor: skillsCursor =>
        skillsCursor
          ? this.encodeResourceCursor({
              providerId: SKILLS_RESOURCE_CURSOR_ID,
              cursor: skillsCursor
            })
          : firstProviderId
            ? this.encodeResourceCursor({ providerId: firstProviderId })
            : undefined
    });
  }

  private async fireSkillRequested(
    method: FabricEvents['skill.requested:after']['method'],
    succeeded: boolean
  ) {
    if (!this.session.instanceOid) return;

    await Fabric.fire('skill.requested:after', {
      instanceOid: this.session.instanceOid,
      sessionOid: this.session.oid,
      method,
      succeeded
    });
  }

  private async handleResourceReadMessage(
    id: ID,
    opts: {
      uri: string;
      waitForResponse: boolean;
      request: JSONRPCMessage;
    }
  ) {
    let skills = isSkillResourceUri(opts.uri) ? await this.manager.getRequestSkills() : null;
    let skillResource = skills ? await readSkillResource({ skills, id, uri: opts.uri }) : null;
    if (skillResource) {
      await this.fireSkillRequested('resources/read', !('error' in skillResource));
      return { store: false, mcp: skillResource };
    }

    let providers = await this.manager.listProviders();

    let match: {
      provider: (typeof providers)[number];
      originalName: string;
      finalName: string;
    } | null = null;
    try {
      match = parseNameFromSessionProviderTemplates(opts.uri, providers);
    } catch (error: any) {
      return {
        store: true,
        mcp: {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32000,
            message: error.message
          }
        } satisfies JSONRPCErrorResponse
      };
    }

    if (!match) {
      return {
        store: true,
        mcp: {
          jsonrpc: '2.0',
          id,
          error: {
            code: this.isModern ? MODERN_ERROR_CODES.invalidParams : -32000,
            message: 'No provider found for resource URI'
          }
        } satisfies JSONRPCErrorResponse
      };
    }

    let resourceReadTool = await this.manager.getInternalToolByProviderType({
      provider: match.provider,
      type: 'mcp.resources_read'
    });

    let checkResourceAccess = checkResourceAccessManager(resourceReadTool.sessionProvider);
    if (!checkResourceAccess(match.originalName).allowed) {
      return {
        store: true,
        mcp: {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32000,
            message: 'Resource access not allowed'
          }
        } satisfies JSONRPCErrorResponse
      };
    }

    let result = await this.withProgressNotification(
      opts.request,
      async () =>
        await this.manager.callTool({
          toolId: resourceReadTool.key,
          input: {
            type: 'mcp',
            data: {
              jsonrpc: '2.0',
              method: 'resources/read',
              id,
              params: {
                uri: match.originalName,
                _meta: (opts.request as any)?.params?._meta
              }
            } satisfies JSONRPCRequest & ReadResourceRequest
          },
          waitForResponse: opts.waitForResponse,
          transport: 'mcp'
        }),
      () => `Still reading resource ${opts.uri}`
    );

    return {
      store: true,
      message: result.message,
      mcp: await conduitResultToMcpMessage(result)
    };
  }

  private async handleToolCallMessage(
    id: ID,
    msg: CallToolRequest & JSONRPCRequest,
    opts: { waitForResponse: boolean },
    clientCall: ClientCall | null
  ) {
    let result = await this.withProgressNotification(
      msg,
      async () =>
        await this.manager.callTool({
          clientMcpId: id,
          clientCall,
          toolId: msg.params.name,
          input: {
            type: 'mcp',
            data: msg
          },
          waitForResponse: opts.waitForResponse,
          transport: 'mcp'
        }),
      () => `Still processing tool ${msg.params.name}`
    );

    if (!opts.waitForResponse) return { message: result.message };

    let isMetorialExplorer = this.connection?.participant?.name === 'Metorial Explorer';
    let res = await conduitResultToMcpMessage(result);

    if (isMetorialExplorer) {
      // @ts-ignore
      delete res?.result?.structuredContent;
    }

    return {
      store: true,
      message: result.message,
      mcp: res
    };
  }

  private async handlePromptGetMessage(
    id: ID,
    msg: GetPromptRequest & JSONRPCRequest,
    opts: { waitForResponse: boolean }
  ) {
    let result = await this.withProgressNotification(
      msg,
      async () =>
        await this.manager.callTool({
          clientMcpId: id,
          toolId: msg.params.name,
          input: {
            type: 'mcp',
            data: msg
          },
          waitForResponse: opts.waitForResponse,
          transport: 'mcp'
        }),
      () => `Still processing prompt ${msg.params.name}`
    );

    if (!opts.waitForResponse) return { message: result.message };

    return {
      store: true,
      message: result.message,
      mcp: await conduitResultToMcpMessage(result)
    };
  }

  #serverInfoPromise: Promise<ModernServerInfo> | null = null;
  getServerInfo() {
    this.#serverInfoPromise ??= this.buildServerInfo();
    return this.#serverInfoPromise;
  }

  private async buildServerInfo(): Promise<ModernServerInfo> {
    let providers = await this.manager.listProviders();

    let title =
      this.session.sharedProviderName ?? providers.map(p => p.provider.name).join(', ');
    let description = [
      this.session.sharedProviderDescription,
      ...providers.map(p => `# ${p.provider.name}\n${p.provider.description ?? ''}`.trim())
    ]
      .filter(Boolean)
      .join('\n\n')
      .trim();

    return {
      name:
        providers.length === 1
          ? Cases.toPascalCase(providers[0]!.provider.name)
          : 'UnifiedProvider',
      title,
      version: '1.0.0',
      description
    };
  }

  private async getServerCapabilities() {
    let skills = await this.manager.getRequestSkills();
    if (!skills) return SERVER_CAPABILITIES;

    return {
      ...SERVER_CAPABILITIES,
      extensions: { [SKILLS_EXTENSION_ID]: { directoryRead: true } }
    };
  }

  private async handleInitMessage(id: ID, msg: InitializeRequest) {
    let init = msg.params;
    let client = init.clientInfo;

    await this.manager.initialize({
      client: {
        ...client,
        name: client.name || 'Unknown',
        identifier: [client.name, client.version].filter(Boolean).join('@').trim() ?? 'unknown'
      },
      mcpCapabilities: init.capabilities,
      mcpProtocolVersion: init.protocolVersion,
      mcpTransport: this.mcpTransport
    });

    let serverInfo = await this.getServerInfo();

    return {
      store: true,
      mcp: {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: init.protocolVersion,
          capabilities: await this.getServerCapabilities(),
          serverInfo
        } satisfies InitializeResult
      } satisfies JSONRPCResponse
    };
  }

  private async handleDiscoverMessage(id: ID) {
    let serverInfo = await this.getServerInfo();

    return {
      store: true,
      mcp: {
        jsonrpc: '2.0',
        id,
        result: {
          supportedVersions: SUPPORTED_SESSIONLESS_VERSIONS,
          capabilities: await this.getServerCapabilities(),
          ...(serverInfo.description ? { instructions: serverInfo.description } : {})
        }
      } satisfies JSONRPCResponse
    };
  }

  private async handleInitializedMessage(msg: InitializedNotification) {
    return {
      store: true,
      mcp: null
    };
  }
}
