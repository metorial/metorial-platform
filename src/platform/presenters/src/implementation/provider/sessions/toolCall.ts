import { v } from '@lowerdeck/validation';
import {
  messageInputToToolCall,
  messageOutputToToolCall,
  presentToolCallAttachment,
  replaceToolCallAttachmentsInOutput
} from '@metorial-subspace/db';
import { Presenter } from '@metorial/presenter';
import { toolCallType } from '../../../types';
import { v1ProviderToolPresenter } from '../provider';
import { omittedBodyDescription, presentOmittedBody } from './omittedBody';
import { v1SessionErrorPresenter } from './sessionError';
import { v1SessionParticipantPresenter } from './sessionParticipant';

let intentTextLimit = 1024;

let presentIntentText = (value: string | null) => {
  let text = value?.trim();
  if (!text) return null;
  if (text.length <= intentTextLimit) return text;

  return `${text
    .slice(0, intentTextLimit - 1)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd()}…`;
};

let toolCallIntentSchema = v.nullable(
  v.object({
    operation: v.nullable(
      v.string({
        description:
          'What the caller intended to accomplish. Null when the caller supplied no description.'
      })
    ),
    rationale: v.nullable(
      v.string({
        description:
          'Why the caller made the call. Null when the caller supplied no rationale.'
      })
    )
  }),
  {
    description:
      'Caller-supplied intent retained with the call. Null when unavailable. Long values end with an ellipsis.'
  }
);

export let v1ProviderToolCallPresenter = Presenter.create(toolCallType)
  .presenter(async ({ toolCall }, opts) => {
    let output = toolCall.message.output;
    if (output?.type === 'tool.result') {
      output = replaceToolCallAttachmentsInOutput(
        output,
        await Promise.all(toolCall.attachments.map(presentToolCallAttachment))
      );
    }

    return {
      object: 'session.tool_call' as const,

      id: toolCall.id,
      tool_key: toolCall.toolKey,

      // Runtime was always tool_call even though the unchanged schema permits all message types.
      type: 'tool_call' as typeof toolCall.message.type,
      status: toolCall.message.status,
      source: toolCall.message.source,

      transport: toolCall.message.transport,

      session_id: toolCall.message.session.id,
      message_id: toolCall.message.id,
      session_provider_id: toolCall.message.sessionProvider?.id ?? null,
      connection_id: toolCall.message.connection?.id ?? null,
      provider_run_id: toolCall.message.providerRun?.id ?? null,

      sender_participant: toolCall.message.senderParticipant
        ? await v1SessionParticipantPresenter
            .present({ sessionParticipant: toolCall.message.senderParticipant }, opts)
            .run()
        : null,
      responder_participant: toolCall.message.responderParticipant
        ? await v1SessionParticipantPresenter
            .present({ sessionParticipant: toolCall.message.responderParticipant }, opts)
            .run()
        : null,

      tool: await v1ProviderToolPresenter.present({ tool: toolCall.tool }, opts).run(),

      input: toolCall.message.inputOmitted
        ? presentOmittedBody(toolCall.message.inputSize)
        : toolCall.message.input
          ? await messageInputToToolCall(toolCall.message.input, toolCall.message)
          : null,
      output: toolCall.message.outputOmitted
        ? presentOmittedBody(toolCall.message.outputSize)
        : output
          ? await messageOutputToToolCall(output, toolCall.message)
          : null,

      error: toolCall.message.error
        ? await v1SessionErrorPresenter
            .present({ sessionError: toolCall.message.error }, opts)
            .run()
        : null,

      created_at: toolCall.createdAt
    };
  })
  .schema(
    v.object({
      object: v.literal('session.tool_call', {
        description: 'String representing the object’s type.'
      }),

      id: v.string({
        name: 'id',
        description: 'Unique ID.',
        examples: ['tcl_8hJkLmNpQrStUvWx']
      }),
      tool_key: v.string({
        name: 'tool_key',
        description: 'The key identifying the tool that was called.',
        examples: ['create_issue', 'search_code']
      }),

      type: v.enumOf(['tool_call', 'mcp_control', 'mcp_message', 'unknown'], {
        name: 'type',
        description: 'Always `tool_call`.'
      }),
      status: v.enumOf(['waiting_for_response', 'failed', 'succeeded'], {
        name: 'status',
        description: '`waiting_for_response` until the tool replies.'
      }),
      source: v.enumOf(['client', 'provider'], {
        name: 'source',
        description: 'Whether the client or the provider made the call.'
      }),
      transport: v.enumOf(['tool_call', 'mcp', 'metorial_protocol', 'system'], {
        name: 'transport',
        description: 'Transport protocol used'
      }),

      session_id: v.string({
        name: 'session_id',
        description: 'Session the tool was called in.',
        examples: ['ses_4dEfGhJkLmNpQrSt']
      }),
      message_id: v.string({
        name: 'message_id',
        description: 'Message that records this call.',
        examples: ['smg_3cDeFgHjKlMnPqRs']
      }),
      session_provider_id: v.nullable(
        v.string({
          name: 'session_provider_id',
          description: 'Session provider that handled the call. `null` when there is none.',
          examples: ['spr_3cDeFgHjKlMnPqRs']
        })
      ),
      connection_id: v.nullable(
        v.string({
          name: 'connection_id',
          description: 'Connection the call belongs to. `null` when there is none.',
          examples: ['scn_2bCdEfGhJkLmNpQr']
        })
      ),
      provider_run_id: v.nullable(
        v.string({
          name: 'provider_run_id',
          description: 'Provider run that produced the call. `null` when there is none.',
          examples: ['prn_8hJkLmNpQrStUvWx']
        })
      ),
      sender_participant: v.nullable(v1SessionParticipantPresenter.schema),
      responder_participant: v.nullable(v1SessionParticipantPresenter.schema),

      tool: v1ProviderToolPresenter.schema,
      error: v.nullable(v1SessionErrorPresenter.schema),

      input: v.nullable(
        v.record(v.any(), {
          name: 'input',
          description: `Input data passed to the tool call. ${omittedBodyDescription}`
        })
      ),
      output: v.nullable(
        v.record(v.any(), {
          name: 'output',
          description: `Output data returned from the tool call. ${omittedBodyDescription}`
        })
      ),

      created_at: v.date({
        name: 'created_at',
        description: 'Creation time.',
        examples: [new Date('2025-09-15T10:30:00Z')]
      })
    })
  )
  .build();

export let dashboardProviderToolCallPresenter = Presenter.create(toolCallType)
  .presenter(async ({ toolCall }, opts) => {
    let base = await v1ProviderToolCallPresenter.present({ toolCall }, opts).run();
    let retainIntent = toolCall.message.retentionLevel !== 'none';
    let operation = retainIntent ? presentIntentText(toolCall.operation) : null;
    let rationale = retainIntent ? presentIntentText(toolCall.rationale) : null;

    return { ...base, intent: operation || rationale ? { operation, rationale } : null };
  })
  .schema(
    v.object({
      ...v1ProviderToolCallPresenter.schema.properties,
      intent: toolCallIntentSchema
    }) as any
  )
  .build();
