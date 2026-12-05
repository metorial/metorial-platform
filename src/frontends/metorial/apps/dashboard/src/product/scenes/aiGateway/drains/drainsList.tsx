import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayLogDrain, useAiGatewayLogDrains } from '@metorial/state';
import { Badge, Button, confirm, Flex, Menu, Text, theme, toast, Tooltip } from '@metorial/ui';
import { RiAddLine, RiMore2Fill, RiShareCircleLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { GatewayEmptyState } from '../common/emptyState';
import { GatewayStatusBadge } from '../common/statusBadge';
import {
  drainProviderLabels,
  formatLag,
  type GatewayLogDrain,
  maxLogDrains,
  summarizeDrainDestination,
  summarizeDrainFilter
} from './drainFields';
import { drainProviderIcons, showDrainDialog } from './drainForm';
import { showSigningSecretDialog } from './signingSecretDialog';

let Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 12px;
`;

let Card = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.background};
  box-shadow: ${theme.shadows.small};
  min-width: 0;
`;

let Icon = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 32px;
  height: 32px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  background: ${theme.colors.gray100};
  color: ${theme.colors.gray800};

  svg {
    width: 18px;
    height: 18px;
  }
`;

let Meta = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 12px;
  border-top: 1px solid ${theme.colors.gray300};
`;

let MetaRow = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: ${theme.colors.gray700};
  min-width: 0;

  & > :last-child {
    color: ${theme.colors.gray900};
    text-align: right;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

let Truncate = styled.div`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

let DrainStatus = ({ drain }: { drain: GatewayLogDrain }) => {
  let badge = <GatewayStatusBadge status={drain.status} size="1" />;

  return drain.status == 'paused_by_error' && drain.statusMessage ? (
    <Tooltip content={drain.statusMessage}>
      <span>{badge}</span>
    </Tooltip>
  ) : (
    badge
  );
};

let DrainMenu = ({ instanceId, drain }: { instanceId: string; drain: GatewayLogDrain }) => {
  let loader = useAiGatewayLogDrain(instanceId, drain.id);
  let update = loader.useUpdateMutator();
  let rotate = loader.useRotateSecretMutator();
  let remove = loader.useDeleteMutator();
  let paused = drain.status != 'active';

  let busy = update.isLoading || rotate.isLoading || remove.isLoading;

  return (
    <Menu
      items={[
        {
          id: 'edit',
          label: 'Edit',
          onClick: () => showDrainDialog({ instanceId, drain })
        },
        {
          id: 'status',
          label: paused ? 'Resume' : 'Pause',
          description:
            drain.status == 'paused_by_error'
              ? 'Retries delivery from where it stopped.'
              : undefined,
          onClick: async () => {
            let [res] = await update.mutate({ status: paused ? 'active' : 'paused' });
            if (res) toast.success(paused ? 'Drain resumed' : 'Drain paused');
          }
        },
        ...(drain.provider == 'webhook'
          ? [
              {
                id: 'rotate',
                label: 'Rotate Signing Secret',
                onClick: () =>
                  confirm({
                    title: 'Rotate Signing Secret',
                    description: `The current secret for ${drain.name} stops working immediately. Update your endpoint with the new one right away.`,
                    confirmText: 'Rotate Secret',
                    onConfirm: async () => {
                      let [res] = await rotate.mutate({});
                      if (res?.signingSecret) {
                        showSigningSecretDialog({
                          secret: res.signingSecret,
                          drainName: res.name,
                          rotated: true
                        });
                      }
                    }
                  })
              }
            ]
          : []),
        { type: 'separator' as const },
        {
          id: 'delete',
          label: 'Delete',
          onClick: () =>
            confirm({
              title: `Delete ${drain.name}`,
              description:
                'Delivery stops and the stored credentials are discarded. This cannot be undone.',
              confirmText: 'Delete Drain',
              onConfirm: async () => {
                let [res] = await remove.mutate({});
                if (res) toast.success('Drain deleted');
              }
            })
        }
      ]}
    >
      <Button
        size="1"
        variant="outline"
        icon={<RiMore2Fill />}
        title="Drain actions"
        aria-label="Drain actions"
        loading={busy}
      />
    </Menu>
  );
};

let DrainCard = ({
  instanceId,
  drain,
  canWrite
}: {
  instanceId: string;
  drain: GatewayLogDrain;
  canWrite: boolean;
}) => {
  let lag = formatLag(drain.lagSeconds);

  return (
    <Card>
      <Flex align="start" justify="space-between" gap={12}>
        <Flex align="center" gap={10} style={{ minWidth: 0 }}>
          <Icon>{drainProviderIcons[drain.provider]}</Icon>
          <Flex direction="column" gap={2} style={{ minWidth: 0 }}>
            <Truncate>
              <Text size="2" weight="strong">
                {drain.name}
              </Text>
            </Truncate>
            <Text size="1" color="gray600">
              {drainProviderLabels[drain.provider]}
            </Text>
          </Flex>
        </Flex>

        <Flex align="center" gap={6}>
          <DrainStatus drain={drain} />
          {canWrite ? <DrainMenu instanceId={instanceId} drain={drain} /> : null}
        </Flex>
      </Flex>

      <Truncate>
        <Text size="2" color="gray700">
          {summarizeDrainDestination(drain)}
        </Text>
      </Truncate>

      <Meta>
        <MetaRow>
          <span>Requests</span>
          <span title={summarizeDrainFilter(drain.filter)}>
            {summarizeDrainFilter(drain.filter)}
          </span>
        </MetaRow>
        <MetaRow>
          <span>Content</span>
          <span>
            {drain.includeContent ? (
              <Badge color="blue" size="1">
                Included
              </Badge>
            ) : (
              'Metadata only'
            )}
          </span>
        </MetaRow>
        <MetaRow>
          <span>Last Delivery</span>
          <span>
            {drain.lastDeliveredAt
              ? `${formatRelativeTime(drain.lastDeliveredAt)}${lag ? ` · ${lag}` : ''}`
              : 'Not delivered yet'}
          </span>
        </MetaRow>
        {drain.secretHint ? (
          <MetaRow>
            <span>{drain.provider == 'webhook' ? 'Signing Secret' : 'Credentials'}</span>
            <span>{drain.secretHint}</span>
          </MetaRow>
        ) : null}
      </Meta>
    </Card>
  );
};

export let useLogDrainCount = (instanceId: string | null | undefined) => {
  let drains = useAiGatewayLogDrains(instanceId, { limit: 50 });
  return drains.data ? drains.data.items.length : null;
};

export let AddDrainButton = ({ instanceId }: { instanceId: string }) => {
  let count = useLogDrainCount(instanceId);
  let atLimit = count !== null && count >= maxLogDrains;

  let button = (
    <Button
      size="2"
      iconLeft={<RiAddLine />}
      disabled={atLimit}
      onClick={() => showDrainDialog({ instanceId })}
    >
      Add Drain
    </Button>
  );

  return atLimit ? (
    <Tooltip content={`Up to ${maxLogDrains} drains per instance`}>
      <span>{button}</span>
    </Tooltip>
  ) : (
    button
  );
};

export let DrainsList = ({
  instanceId,
  canWrite
}: {
  instanceId: string;
  canWrite: boolean;
}) => {
  let drains = useAiGatewayLogDrains(instanceId, { limit: 50 });

  return renderWithLoader({ drains })(({ drains }) =>
    drains.data.items.length ? (
      <Grid>
        {drains.data.items.map(drain => (
          <DrainCard
            key={drain.id}
            instanceId={instanceId}
            drain={drain}
            canWrite={canWrite}
          />
        ))}
      </Grid>
    ) : (
      <GatewayEmptyState
        icon={<RiShareCircleLine />}
        title="Stream logs to your own tools"
        description="A drain sends request logs to a webhook, an OpenTelemetry collector, Datadog, Splunk or an S3 bucket as requests complete. Add up to five per instance."
        actions={canWrite ? <AddDrainButton instanceId={instanceId} /> : undefined}
      />
    )
  );
};
