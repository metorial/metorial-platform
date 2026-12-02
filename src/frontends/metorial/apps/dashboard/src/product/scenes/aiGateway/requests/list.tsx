import type {
  DashboardInstanceAiGatewayInferenceLogsListOutput,
  DashboardInstanceAiGatewayInferenceLogsListQuery
} from '@metorial/dashboard-sdk';
import { col, createDataList, deleteAction } from '@metorial/data-list';
import { useAiGatewayInferenceLogs, useDeleteAiGatewayInferenceLog } from '@metorial/state';
import React from 'react';
import { formatTokens } from '../common/format';
import { dialectLabels, operationLabels, sourceLabels } from './summary';
import {
  ActorCell,
  CostCell,
  LatencyCell,
  ModelCell,
  ProviderCell,
  StatusCell,
  TimeCell,
  TokenCell,
  TokensCell,
  useConnectionNames
} from './table';

type InferenceLog = DashboardInstanceAiGatewayInferenceLogsListOutput['items'][number];

type ListProps = {
  instanceId: string;
  query: DashboardInstanceAiGatewayInferenceLogsListQuery;
};

let statusColumn = col.custom<InferenceLog>({
  id: 'status',
  header: 'Status',
  render: log => <StatusCell log={log} />
});

let providerColumn = col.custom<
  InferenceLog,
  ListProps,
  { connectionNames: Map<string, string> }
>({
  id: 'provider',
  header: 'Provider',
  render: (log, _props, ctx) => (
    <ProviderCell log={log} connectionNames={ctx.connectionNames} />
  )
});

let tokensColumn = col.custom<InferenceLog>({
  id: 'tokens',
  header: 'Tokens',
  render: log => <TokensCell log={log} />
});

let costColumn = col.custom<InferenceLog>({
  id: 'cost',
  header: 'Cost',
  render: log => <CostCell log={log} />
});

let latencyColumn = col.custom<InferenceLog>({
  id: 'latency',
  header: 'Latency',
  render: log => <LatencyCell log={log} />
});

let timeColumn = col.custom<InferenceLog>({
  id: 'time',
  header: 'Time',
  render: log => <TimeCell date={log.createdAt} />
});

let createList = (name: string, canDelete: boolean) =>
  createDataList<ListProps>(name)
    .context(props => ({ connectionNames: useConnectionNames(props.instanceId) }))
    .paginated(({ props }) => useAiGatewayInferenceLogs(props.instanceId, props.query))
    .columns([
      col.custom<InferenceLog>({
        id: 'actor',
        header: 'Actor',
        render: log => <ActorCell log={log} />
      }),
      statusColumn,
      col.custom<InferenceLog>({
        id: 'model',
        header: 'Model',
        render: log => <ModelCell log={log} />
      }),
      providerColumn,
      tokensColumn,
      costColumn,
      latencyColumn,
      timeColumn,
      col.custom<InferenceLog>({
        id: 'token',
        header: 'Token',
        isDefault: false,
        render: log => <TokenCell log={log} />
      }),
      col.text<InferenceLog>({
        id: 'source',
        header: 'Source',
        isDefault: false,
        get: log => sourceLabels[log.source]
      }),
      col.text<InferenceLog>({
        id: 'operation',
        header: 'Operation',
        isDefault: false,
        get: log => operationLabels[log.operation]
      }),
      col.text<InferenceLog>({
        id: 'dialect',
        header: 'API',
        isDefault: false,
        get: log => dialectLabels[log.dialect]
      }),
      col.text<InferenceLog>({
        id: 'inputTokens',
        header: 'Input Tokens',
        isDefault: false,
        get: log => (log.usage ? formatTokens(log.usage.input.total) : '—')
      }),
      col.text<InferenceLog>({
        id: 'outputTokens',
        header: 'Output Tokens',
        isDefault: false,
        get: log => (log.usage ? formatTokens(log.usage.output.total) : '—')
      }),
      col.text<InferenceLog>({
        id: 'attempts',
        header: 'Attempts',
        isDefault: false,
        get: log => String(log.attempts.length)
      }),
      col.text<InferenceLog>({
        id: 'finishReason',
        header: 'Finish Reason',
        isDefault: false,
        get: log => log.finishReason ?? '—'
      }),
      col.text<InferenceLog>({
        id: 'errorCode',
        header: 'Error',
        isDefault: false,
        get: log => log.error?.code ?? '—'
      }),
      col.text<InferenceLog>({
        id: 'requestId',
        header: 'Request ID',
        isDefault: false,
        get: log => log.requestId ?? '—'
      }),
      col.id<InferenceLog>()
    ])
    .itemActions(
      canDelete
        ? [
            deleteAction<InferenceLog, ListProps>({
              noun: 'Request',
              useMutate: () => useDeleteAiGatewayInferenceLog(),
              input: (row, { props }) => ({
                instanceId: props.instanceId,
                inferenceLogId: row.id
              })
            })
          ]
        : []
    )
    .build();

export let GatewayRequestsList = createList('ai-gateway-requests', false);

export let GatewayRequestsDeletableList = createList('ai-gateway-requests', true);

export let GatewayModelRequestsList = createDataList<ListProps>('ai-gateway-model-requests', {
  customizable: false
})
  .context(props => ({ connectionNames: useConnectionNames(props.instanceId) }))
  .paginated(({ props }) => useAiGatewayInferenceLogs(props.instanceId, props.query))
  .columns([timeColumn, statusColumn, providerColumn, tokensColumn, costColumn, latencyColumn])
  .build();
