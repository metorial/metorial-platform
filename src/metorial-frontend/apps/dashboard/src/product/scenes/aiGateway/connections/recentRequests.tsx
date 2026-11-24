import { renderWithLoader } from '@metorial/data-hooks';
import { aiGatewayInferenceLogsLoader } from '@metorial/state';
import { Spacer, Text } from '@metorial/ui';
import { Box, Table } from '@metorial/ui-product';
import React from 'react';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { useGatewayAccess } from '../common/access';
import { formatDurationMs, formatTokens, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ModelChip } from '../common/modelChip';
import { GatewayStatusBadge } from '../common/statusBadge';

let recentLimit = 10;

let TableEmpty = styled.div`
  padding: 20px;
`;

export let ConnectionRecentRequests = ({
  connectionId,
  range
}: {
  connectionId: string;
  range: { from: Date; to: Date };
}) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let logs = aiGatewayInferenceLogsLoader.use(
    access.instanceId && access.canReadLogs
      ? {
          instanceId: access.instanceId,
          providerConnectionId: connectionId,
          from: range.from,
          to: range.to,
          limit: recentLimit,
          order: 'desc'
        }
      : null
  );

  if (!access.canReadLogs) return null;

  return (
    <>
      <Spacer height={20} />
      <Box
        title="Recent Requests"
        description="The latest requests sent through this connection."
        noPadding
      >
        {renderWithLoader({ logs })(({ logs }) =>
          logs.data.items.length ? (
            <Table
              headers={['Time', 'Model', 'Status', 'Tokens', 'Duration', 'Cost']}
              data={logs.data.items.map(log => ({
                href: links.requestHref(log.id),
                data: [
                  formatRelativeTime(log.timing.receivedAt),
                  log.model ? (
                    <ModelChip key="model" slug={log.model.slug} link={false} />
                  ) : (
                    log.requestedModel
                  ),
                  <GatewayStatusBadge key="status" status={log.status} size="1" />,
                  log.usage
                    ? `${formatTokens(log.usage.input.total)} → ${formatTokens(log.usage.output.total)}`
                    : '—',
                  formatDurationMs(log.timing.totalMs),
                  formatUsd(log.cost.totalUsd)
                ]
              }))}
            />
          ) : (
            <TableEmpty>
              <Text size="2" color="gray600">
                No requests went through this connection in this range.
              </Text>
            </TableEmpty>
          )
        )}
      </Box>
    </>
  );
};
