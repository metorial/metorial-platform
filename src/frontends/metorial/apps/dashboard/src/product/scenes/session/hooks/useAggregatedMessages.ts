import { DashboardInstanceSessionsMessagesGetOutput } from '@metorial/dashboard-sdk';
import { useMemo } from 'react';
import { getMessagePayload } from '../../sessionMessages/utils';

export interface AggregatedMessages {
  unifiedId: string;
  originalId?: string;
  method?: string;

  request: DashboardInstanceSessionsMessagesGetOutput;
  response?: DashboardInstanceSessionsMessagesGetOutput;
}

export let useAggregatedMessages = (
  messages: DashboardInstanceSessionsMessagesGetOutput[] | undefined | null
) => {
  return useMemo(() => {
    if (!messages) return new Map<string, AggregatedMessages>();

    let map = new Map<string, AggregatedMessages>();

    for (let message of messages) {
      let mcpTransport = message.transport?.mcp;
      if (!mcpTransport) continue;

      let payload = getMessagePayload(message);
      let msgId = String(payload.id ?? mcpTransport.id);
      let current = (map.get(msgId) ?? {}) as AggregatedMessages;

      current.unifiedId = msgId;

      current.originalId =
        typeof payload.id === 'string' || typeof payload.id === 'number'
          ? String(payload.id)
          : undefined;

      let method =
        typeof payload.method === 'string'
          ? payload.method
          : message.toolCall
            ? 'tools/call'
            : undefined;

      if (method) {
        current.method = method;
        current.request = message;
      } else {
        current.response = message;
      }

      map.set(msgId, current);
    }

    return map;
  }, [messages]);
};
