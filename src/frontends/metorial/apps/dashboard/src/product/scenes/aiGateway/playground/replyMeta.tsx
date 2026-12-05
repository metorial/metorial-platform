import type { DashboardInstanceAiGatewayInferenceLogsGetOutput } from '@metorial/dashboard-sdk';
import { Badge, Button, Tooltip, useCopy } from '@metorial/ui';
import { RiCheckLine, RiFileCopyLine, RiFileList3Line } from '@remixicon/react';
import React from 'react';
import { formatDurationMs, formatTokens, formatUsd } from '../common/format';
import { ModelChip } from '../common/modelChip';
import { ProviderLogo } from '../common/logos';
import type { PlaygroundAssistantMessage } from './messages';
import { useReplyLog } from './replyLog';
import { ReplyMetaRow } from './thread';

type InferenceLog = DashboardInstanceAiGatewayInferenceLogsGetOutput;

export let describeRoute = (virtualModel: InferenceLog['virtualModel']) => {
  if (!virtualModel) return null;
  if (virtualModel.reason == 'sticky') return 'Sticky route';
  return virtualModel.ruleId ? `Rule: ${virtualModel.ruleId}` : 'Otherwise';
};

let MetaContent = ({
  message,
  log,
  logPending,
  logGaveUp,
  onViewRequest
}: {
  message: PlaygroundAssistantMessage;
  log?: InferenceLog | null;
  logPending?: boolean;
  logGaveUp?: boolean;
  onViewRequest?: (requestId: string) => void;
}) => {
  let servedModel = log?.model?.slug ?? message.servedModel;
  let provider = log?.route?.provider ?? message.provider;
  let route = describeRoute(log?.virtualModel ?? null);
  let ttft = log?.timing.timeToFirstTokenMs ?? message.timeToFirstTokenMs;
  let cost = log ? log.cost.totalUsd : message.usage?.costUsd;
  let inputTokens = log?.usage?.input.total ?? message.usage?.inputTokens;
  let outputTokens = log?.usage?.output.total ?? message.usage?.outputTokens;
  let cached = log?.cache?.hit ?? message.cache?.status == 'hit';
  let showServedModel = !!servedModel && servedModel != message.requestedModel;
  let { copied, copy } = useCopy(message.text);

  return (
    <ReplyMetaRow>
      {showServedModel && <ModelChip slug={servedModel!} link={false} logoSize={20} />}
      {provider && (
        <Tooltip content={`Served by ${provider}`}>
          <ProviderLogo provider={provider} />
        </Tooltip>
      )}
      {route && <span>{route}</span>}
      {ttft !== null && ttft !== undefined && (
        <span>{formatDurationMs(ttft)} to first token</span>
      )}
      {inputTokens !== undefined && outputTokens !== undefined && (
        <span>
          {formatTokens(inputTokens)} in · {formatTokens(outputTokens)} out
        </span>
      )}
      {cost !== null && cost !== undefined && <span>{formatUsd(cost)}</span>}
      {cached && (
        <Badge color="blue" size="1">
          Cached
        </Badge>
      )}
      {logGaveUp && <span>Details will appear in Requests shortly</span>}
      {message.text && (
        <Button
          type="button"
          size="1"
          variant="ghost"
          iconLeft={copied ? <RiCheckLine /> : <RiFileCopyLine />}
          onClick={() => copy()}
        >
          Copy
        </Button>
      )}
      {message.requestId && onViewRequest && !logGaveUp && (
        <Button
          type="button"
          size="1"
          variant="ghost"
          iconLeft={<RiFileList3Line />}
          disabled={logPending}
          onClick={() => onViewRequest(message.requestId!)}
        >
          View Request
        </Button>
      )}
    </ReplyMetaRow>
  );
};

let LoggedReplyMeta = ({
  instanceId,
  message,
  onViewRequest,
  renderLog
}: {
  instanceId: string;
  message: PlaygroundAssistantMessage;
  onViewRequest?: (requestId: string) => void;
  renderLog?: (log: InferenceLog) => React.ReactNode;
}) => {
  let reply = useReplyLog(instanceId, message.requestId);

  return (
    <>
      {reply.log && renderLog?.(reply.log)}
      <MetaContent
        message={message}
        log={reply.log}
        logPending={reply.isPending}
        logGaveUp={reply.gaveUp}
        onViewRequest={onViewRequest}
      />
    </>
  );
};

export let ReplyMeta = ({
  instanceId,
  message,
  canReadLogs,
  onViewRequest,
  renderLog
}: {
  instanceId: string;
  message: PlaygroundAssistantMessage;
  canReadLogs: boolean;
  onViewRequest?: (requestId: string) => void;
  renderLog?: (log: InferenceLog) => React.ReactNode;
}) => {
  if (message.status == 'pending' || message.status == 'streaming') return null;

  if (canReadLogs && message.requestId) {
    return (
      <LoggedReplyMeta
        instanceId={instanceId}
        message={message}
        onViewRequest={onViewRequest}
        renderLog={renderLog}
      />
    );
  }

  if (!message.servedModel && !message.usage && !message.text) return null;

  return (
    <MetaContent message={message} onViewRequest={canReadLogs ? onViewRequest : undefined} />
  );
};
