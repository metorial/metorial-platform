import type { AssistantLiveStateItem } from '@metorial/state';
import { Error } from '@metorial/ui';
import styled from 'styled-components';
import { ApprovalCard, hasOpenApproval } from './approvalCard';
import {
  JsonBlock,
  ToolContentStack,
  ToolDisclosureCard,
  ToolSection,
  ToolSectionLabel,
  unwrapMcpOutput
} from './shared';

type McpItem = Extract<AssistantLiveStateItem, { type: 'tool' }>;

let CallBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 6px 10px 0;

  & + & {
    border-top: 1px solid color-mix(in srgb, currentColor 8%, transparent);
  }
`;

let CallTitle = styled.div`
  font-size: 13px;
  font-weight: 500;
`;

let CallSummary = styled.div`
  font-size: 12px;
  color: color-mix(in srgb, currentColor 58%, transparent);
  word-break: break-word;
`;

let getCallSummary = (input: unknown) => {
  if (!input || typeof input != 'object' || Array.isArray(input)) return null;

  let entries = Object.entries(input).filter(
    ([, value]) => value !== undefined && value !== null && value !== ''
  );
  if (!entries.length) return null;

  return entries
    .slice(0, 2)
    .map(([key, value]) => {
      let text = typeof value == 'string' ? value : JSON.stringify(value);
      return `${key}: ${text.length > 36 ? `${text.slice(0, 33)}...` : text}`;
    })
    .join('  ');
};

type ToolPresentation = {
  running: string;
  done: string;
  secondary?: (calls: McpItem['calls']) => string | null;
};

let getRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value == 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

let metadataFieldLabels: Record<string, string> = {
  name: 'name',
  description: 'description',
  clientName: 'client name',
  clientDescription: 'client description'
};

let toolPresentations: Record<string, ToolPresentation> = {
  read_document: {
    running: 'Reading document',
    done: 'Read document',
    secondary: calls => {
      let titles = calls
        .map(call => getRecord(unwrapMcpOutput(call.output)).title)
        .filter((title): title is string => typeof title == 'string' && !!title);
      return titles.length ? titles[titles.length - 1]! : null;
    }
  },
  update_skill_metadata: {
    running: 'Updating skill details',
    done: 'Updated skill details',
    secondary: calls => {
      let fields = new Set<string>();
      for (let call of calls) {
        for (let [key, value] of Object.entries(getRecord(call.input))) {
          if (value !== undefined && metadataFieldLabels[key]) {
            fields.add(metadataFieldLabels[key]!);
          }
        }
      }
      return fields.size ? [...fields].join(', ') : null;
    }
  },
  write_client_description: {
    running: 'Writing client description',
    done: 'Wrote client description'
  }
};

let getCallsStatus = (calls: McpItem['calls']): 'running' | 'completed' | 'failed' => {
  let hasFailure = calls.some(call => call.status == 'failed' && !isDeniedCall(call));
  if (hasFailure) return 'failed';

  let isActive = calls.some(
    call => call.status == 'running' || call.status == 'waiting_for_user'
  );
  return isActive ? 'running' : 'completed';
};

let isDeniedCall = (call: McpItem['calls'][number]) => call.approval?.decision == 'deny';

let McpToolBody = (p: { item: McpItem; calls: McpItem['calls'] }) => {
  let item = p.item;
  let calls = p.calls;
  let status = getCallsStatus(calls);
  let approvalCall = calls.length == 1 ? calls[0]!.approval : undefined;

  let presentation = toolPresentations[item.tool.key];
  let errors = calls.filter(call => call.error && !isDeniedCall(call));

  let summary = approvalCall
    ? approvalCall.title
    : presentation
      ? status == 'running'
        ? presentation.running
        : presentation.done
      : `${status == 'running' ? 'Running' : 'Ran'} tool ${item.tool.name}`;

  let secondaryText = approvalCall?.decision
    ? approvalCall.decision == 'approve'
      ? 'Approved'
      : 'Denied'
    : presentation?.secondary?.(calls);

  if (presentation) {
    return (
      <ToolDisclosureCard summary={summary} secondaryText={secondaryText} status={status}>
        {errors.length ? (
          <ToolContentStack>
            {errors.map(call => (
              <Error key={call.id}>{call.error!.message}</Error>
            ))}
          </ToolContentStack>
        ) : undefined}
      </ToolDisclosureCard>
    );
  }

  return (
    <ToolDisclosureCard
      summary={summary}
      secondaryText={secondaryText}
      status={status}
      defaultOpen={!approvalCall}
    >
      <ToolContentStack>
        {calls.map(call => (
          <CallBlock key={call.id}>
            <ToolSection>
              <ToolSectionLabel>Input</ToolSectionLabel>
              <JsonBlock value={call.input} />
            </ToolSection>

            {call.output !== undefined && (
              <ToolSection>
                <ToolSectionLabel>Output</ToolSectionLabel>
                <JsonBlock value={unwrapMcpOutput(call.output)} />
              </ToolSection>
            )}

            {call.error && !isDeniedCall(call) && <Error>{call.error.message}</Error>}
          </CallBlock>
        ))}
      </ToolContentStack>
    </ToolDisclosureCard>
  );
};

export let McpToolCard = (p: { item: McpItem; messageId?: string }) => {
  let openApprovals = p.item.calls.filter(hasOpenApproval);
  let otherCalls = p.item.calls.filter(call => !hasOpenApproval(call));

  if (!openApprovals.length) {
    return <McpToolBody item={p.item} calls={otherCalls} />;
  }

  return (
    <ToolContentStack style={{ width: '100%' }}>
      {otherCalls.length ? <McpToolBody item={p.item} calls={otherCalls} /> : null}

      {openApprovals.map(call => (
        <ApprovalCard
          key={call.id}
          toolName={p.item.tool.name}
          call={call}
          messageId={p.messageId}
        />
      ))}
    </ToolContentStack>
  );
};
