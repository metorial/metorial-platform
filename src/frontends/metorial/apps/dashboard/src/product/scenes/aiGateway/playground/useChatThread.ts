import { useCallback, useEffect, useRef, useState } from 'react';
import { joinGatewayUrl, streamChatCompletion } from './client';
import { networkError, type PlaygroundError, PlaygroundRequestError } from './errors';
import {
  createAssistantMessage,
  createUserMessage,
  isReplyActive,
  type PlaygroundAssistantMessage,
  type PlaygroundMessage,
  toTurns
} from './messages';
import {
  buildChatBody,
  type PlaygroundCacheMode,
  type PlaygroundImage,
  type PlaygroundParams,
  type PlaygroundTool
} from './request';
import { PlaygroundSessionError } from './session';
import type { PlaygroundSession } from './sessionKey';

export type ChatSendOptions = {
  model: string;
  systemPrompt?: string | null;
  params?: Partial<PlaygroundParams>;
  tools?: PlaygroundTool[];
  metadata?: Record<string, string> | null;
  cache?: PlaygroundCacheMode;
  getSession: (opts?: { force?: boolean }) => Promise<PlaygroundSession>;
};

let sessionErrorToPlaygroundError = (error: PlaygroundSessionError): PlaygroundError => ({
  kind: error.unavailable ? 'unavailable' : error.forbidden ? 'auth' : 'request',
  status: error.failure.status,
  code: error.failure.code,
  title: error.unavailable ? 'Playground Unavailable' : 'Could Not Start a Session',
  message: error.failure.message
});

export let useChatThread = (initialMessages: PlaygroundMessage[] = []) => {
  let [messages, setMessages] = useState<PlaygroundMessage[]>(initialMessages);
  let messagesRef = useRef(messages);
  messagesRef.current = messages;

  let controllerRef = useRef<AbortController | null>(null);
  let frameRef = useRef<number | null>(null);
  let queuedPatch = useRef<{ id: string; patch: Partial<PlaygroundAssistantMessage> } | null>(
    null
  );

  let patchMessage = useCallback((id: string, patch: Partial<PlaygroundAssistantMessage>) => {
    setMessages(current =>
      current.map(message =>
        message.id == id && message.role == 'assistant' ? { ...message, ...patch } : message
      )
    );
  }, []);

  let flushQueued = useCallback(() => {
    frameRef.current = null;
    let queued = queuedPatch.current;
    queuedPatch.current = null;
    if (queued) patchMessage(queued.id, queued.patch);
  }, [patchMessage]);

  let schedulePatch = useCallback(
    (id: string, patch: Partial<PlaygroundAssistantMessage>) => {
      queuedPatch.current = { id, patch: { ...queuedPatch.current?.patch, ...patch } };
      if (frameRef.current === null) frameRef.current = requestAnimationFrame(flushQueued);
    },
    [flushQueued]
  );

  let settle = useCallback(
    (id: string, patch: Partial<PlaygroundAssistantMessage>) => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;

      let queued = queuedPatch.current?.id == id ? queuedPatch.current.patch : {};
      queuedPatch.current = null;
      patchMessage(id, { ...queued, ...patch });
    },
    [patchMessage]
  );

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    },
    []
  );

  let isStreaming = messages.some(isReplyActive);

  let send = useCallback(
    async (input: { text: string; images?: PlaygroundImage[] }, opts: ChatSendOptions) => {
      let user = createUserMessage(input.text, input.images ?? []);
      let reply = createAssistantMessage(opts.model);
      let history = toTurns([...messagesRef.current, user]);

      setMessages(current => [...current, user, reply]);

      let controller = new AbortController();
      controllerRef.current = controller;

      let body = buildChatBody({
        model: opts.model,
        systemPrompt: opts.systemPrompt,
        turns: history,
        params: opts.params,
        tools: opts.tools
      });

      let attempt = async (force: boolean) => {
        let session = await opts.getSession({ force });

        return streamChatCompletion({
          url: joinGatewayUrl(session.inferenceUrl, session.chatPath),
          token: session.token,
          body,
          metadata: opts.metadata,
          cache: opts.cache,
          signal: controller.signal,
          onHeaders: info =>
            schedulePatch(reply.id, {
              status: 'streaming',
              requestId: info.requestId,
              servedModel: info.model,
              provider: info.provider,
              cache: info.cache
            }),
          onUpdate: (state, timing) =>
            schedulePatch(reply.id, {
              text: state.text,
              reasoning: state.reasoning,
              toolCalls: state.toolCalls,
              usage: state.usage,
              timeToFirstTokenMs: timing.timeToFirstTokenMs
            })
        });
      };

      try {
        let result;
        try {
          result = await attempt(false);
        } catch (error) {
          let expired = error instanceof PlaygroundRequestError && error.error.kind == 'auth';
          if (!expired || controller.signal.aborted) throw error;
          result = await attempt(true);
        }

        settle(reply.id, {
          status: result.completion.error ? 'error' : 'done',
          text: result.completion.text,
          reasoning: result.completion.reasoning,
          toolCalls: result.completion.toolCalls,
          finishReason: result.completion.finishReason,
          usage: result.completion.usage,
          requestId: result.requestId,
          servedModel: result.model,
          provider: result.provider,
          cache: result.cache,
          timeToFirstTokenMs: result.timeToFirstTokenMs,
          totalMs: result.totalMs,
          error: result.completion.error
        });
      } catch (error) {
        if (controller.signal.aborted) {
          settle(reply.id, { status: 'cancelled' });
        } else if (error instanceof PlaygroundSessionError) {
          settle(reply.id, { status: 'error', error: sessionErrorToPlaygroundError(error) });
        } else if (error instanceof PlaygroundRequestError) {
          settle(reply.id, {
            status: 'error',
            error: error.error,
            requestId: error.requestId
          });
        } else {
          settle(reply.id, {
            status: 'error',
            error: networkError((error as Error)?.message)
          });
        }
      } finally {
        if (controllerRef.current == controller) controllerRef.current = null;
      }
    },
    [schedulePatch, settle]
  );

  let stop = useCallback(() => controllerRef.current?.abort(), []);

  let clear = useCallback(() => {
    controllerRef.current?.abort();
    setMessages([]);
  }, []);

  return { messages, setMessages, isStreaming, send, stop, clear };
};

export type ChatThread = ReturnType<typeof useChatThread>;
