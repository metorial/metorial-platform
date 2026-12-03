import {
  DashboardInstanceToolCallsListOutput,
  DashboardInstanceToolCallsListQuery
} from '@metorial/dashboard-sdk';
import {
  col,
  createDataList,
  EmptyValue,
  f,
  withDefaults,
  type DataListVariant,
  type TableColumn,
  type TableLayoutProps
} from '@metorial/data-list';
import { Paths } from '@metorial/frontend-config';
import { useToolCalls } from '@metorial/state';
import { Text, theme } from '@metorial/ui';
import { ID } from '@metorial/ui-product';
import styled from 'styled-components';
import { useInstanceContext, type InstanceContext } from '../../lib/dataList';
import { useAgentTrackingIndividualsVisibility } from '../agentTracking/privacy';
import type { AgentSession } from '../agentTracking/toolCallLinks';
import { AgentSessionCell, useToolCallAgentSessions } from '../agentTracking/toolCallSession';
import { entityFilters } from '../entityFilters';
import { toolCallLinkQuery, toolCallStatus } from './toolCallParts';

type ToolCall = DashboardInstanceToolCallsListOutput['items'][number];

type ToolCallFilters = Omit<
  DashboardInstanceToolCallsListQuery,
  'limit' | 'after' | 'before' | 'cursor'
>;

type ToolCallsListProps = {
  instanceId: string;
  filters?: ToolCallFilters;
  pending?: boolean;
  showIntent?: boolean;
};

let ToolWithIntent = styled.div`
  min-width: 0;
`;

let ToolSubtitle = styled.span`
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
  color: ${theme.colors.gray700};
`;

let ToolKey = styled.span`
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
`;

let IntentPreview = styled.span`
  flex: 1;
  min-width: 0;
  max-width: clamp(8rem, 22vw, 22rem);
  overflow: hidden;
  text-overflow: ellipsis;
`;

let toolCallsList = (name: string) =>
  createDataList<ToolCallsListProps>(name)
    .context(useInstanceContext)
    .filters(props => ({
      status: f.status(toolCallStatus, { description: 'Filter by tool call status' }),
      createdAt: f.createdAt(),
      providerId: f.entity(entityFilters.provider(props.instanceId)),
      toolId: f.entity(entityFilters.tool(props.instanceId)),
      agentId: f.entity(entityFilters.agent(props.instanceId)),
      consumerId: f.entity(entityFilters.consumer(props.instanceId))
    }))
    .search('Search by tool, provider, agent, consumer or tool call ID…')
    .paginated(({ props, filters, search }) => {
      let toolCalls = useToolCalls(
        props.instanceId,
        withDefaults(props.filters, { order: 'desc' as const, ...filters, search })
      );

      return props.pending && !toolCalls.error
        ? { ...toolCalls, isLoading: true, data: null }
        : toolCalls;
    });

let toolColumn = <Item extends ToolCall>() => {
  let nameColumn = col.name<Item>({
    id: 'tool',
    header: 'Tool',
    get: toolCall => toolCall.tool.name,
    description: toolCall => toolCall.tool.key
  });

  return {
    ...nameColumn,
    render: (toolCall: Item, props: ToolCallsListProps, ctx: InstanceContext) => {
      let intent = toolCall.intent?.operation ?? toolCall.intent?.rationale;
      if (!props.showIntent || !intent) return nameColumn.render(toolCall, props, ctx);

      return (
        <ToolWithIntent>
          <Text size="2" weight="strong">
            {toolCall.tool.name || 'Unnamed'}
          </Text>
          <Text size="1" as="div">
            <ToolSubtitle>
              <ToolKey>{toolCall.tool.key}</ToolKey>
              <span aria-hidden="true">·</span>
              <IntentPreview>{intent}</IntentPreview>
            </ToolSubtitle>
          </Text>
        </ToolWithIntent>
      );
    }
  };
};

let toolCallColumns = <Item extends ToolCall>(
  d: { extra?: TableColumn<Item>[]; showAgent?: boolean } = {}
): TableColumn<Item>[] => [
  toolColumn<Item>(),
  col.status<Item, (typeof toolCallStatus.values)[number]>(toolCallStatus),
  col.text<Item>({ id: 'source', header: 'Source', get: toolCall => toolCall.source }),
  col.custom<Item>({
    id: 'agent',
    header: 'Agent',
    isDefault: d.showAgent ?? true,
    render: toolCall => {
      let agentId =
        toolCall.senderParticipant?.agentId ?? toolCall.responderParticipant?.agentId;
      return agentId ? <ID id={agentId} /> : <EmptyValue />;
    }
  }),
  col.refId<Item>('sessionId', toolCall => toolCall.sessionId, {
    header: 'Session',
    isDefault: true
  }),
  ...(d.extra ?? []),
  col.text<Item>({
    id: 'transport',
    header: 'Transport',
    isDefault: false,
    get: toolCall => toolCall.transport
  }),
  col.createdAt<Item>(),
  col.id<Item>({ header: 'Tool Call ID' })
];

let toolCallLink = (toolCall: ToolCall, _props: ToolCallsListProps, ctx: InstanceContext) =>
  Paths.instance.providerSession(
    ctx.organization,
    ctx.project,
    ctx.instance,
    toolCall.sessionId,
    toolCallLinkQuery(toolCall)
  );

let ToolCallsList = toolCallsList('tool-calls')
  .columns(toolCallColumns())
  .link(toolCallLink)
  .build();

let ToolCallsListWithAgentSessions = toolCallsList('tool-calls-with-agent-sessions')
  .enrich((items, { props }) => useToolCallAgentSessions(items, props.instanceId))
  .columns(
    toolCallColumns<ToolCall & { agentSession: AgentSession | null }>({
      showAgent: false,
      extra: [
        col.custom({
          id: 'agentSession',
          header: 'Agent Session',
          interactive: true,
          render: (toolCall, _props, ctx: InstanceContext) => (
            <AgentSessionCell session={toolCall.agentSession} ctx={ctx} />
          )
        })
      ]
    })
  )
  .link(toolCallLink)
  .build();

type ToolCallsTableListProps = ToolCallsListProps &
  TableLayoutProps & { listVariant?: DataListVariant; emptyState: string };

let ToolCallsListForAgentTracking = (props: ToolCallsTableListProps) => {
  let { visibility } = useAgentTrackingIndividualsVisibility();

  if (visibility == 'visible') return <ToolCallsListWithAgentSessions {...props} />;

  return <ToolCallsList {...props} pending={visibility == 'pending'} />;
};

export let ToolCallsTable = ({
  instanceId,
  filters,
  layout,
  listVariant,
  showAgentSessions = false,
  showIntent = false
}: {
  instanceId: string;
  filters?: ToolCallFilters;
  layout?: TableLayoutProps;
  listVariant?: DataListVariant;
  showAgentSessions?: boolean;
  showIntent?: boolean;
}) => {
  let List = showAgentSessions ? ToolCallsListForAgentTracking : ToolCallsList;

  return (
    <List
      {...layout}
      instanceId={instanceId}
      filters={filters}
      listVariant={listVariant}
      showIntent={showIntent}
      emptyState="No tool calls found."
    />
  );
};
