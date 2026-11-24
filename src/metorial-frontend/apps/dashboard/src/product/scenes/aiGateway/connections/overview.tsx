import { Button, Callout, Datalist, RenderDate, Text, theme } from '@metorial/ui';
import { Box, ID } from '@metorial/ui-product';
import { RiRefreshLine } from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { describePricingOverride } from '../catalog/pricing';
import { useGatewayAccess } from '../common/access';
import { formatCount } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ConnectionStatusBadge, useCurrentConnection, type ConnectionDetail } from './shared';

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray800};
`;

let When = ({ date }: { date: Date | null }) =>
  date ? (
    <span title={date.toLocaleString()}>{formatRelativeTime(date)}</span>
  ) : (
    <Text as="span" size="2" color="gray600">
      Never
    </Text>
  );

let StatusCallout = ({ connection }: { connection: ConnectionDetail }) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let enable = useCurrentConnection().connection.useEnableMutator();

  if (connection.status == 'invalid') {
    let unreachable = connection.lastCheck?.status == 'unreachable';

    return (
      <Callout
        color="red"
        action={
          access.canWrite ? (
            <Link to={links.connectionHref(connection.id, 'settings')}>
              <Button as="span" size="1" variant="outline">
                Update Credentials
              </Button>
            </Link>
          ) : undefined
        }
      >
        <strong>
          {unreachable
            ? `${connection.provider.name} is unreachable`
            : 'Credentials are failing'}
        </strong>
        {connection.lastCheck?.message ? ` ${connection.lastCheck.message}` : ''} Requests skip
        this connection until a check passes.
      </Callout>
    );
  }

  if (connection.status == 'pending') {
    return (
      <Callout color="yellow">
        <strong>Checking credentials.</strong> The connection receives traffic once the check
        passes.
      </Callout>
    );
  }

  if (connection.status == 'disabled') {
    return (
      <Callout
        color="gray"
        action={
          access.canWrite ? (
            <Button
              size="1"
              variant="outline"
              loading={enable.isLoading}
              onClick={() => enable.mutate({})}
            >
              Enable
            </Button>
          ) : undefined
        }
      >
        <strong>Disabled.</strong> Disabled connections keep their credentials but receive no
        traffic.
      </Callout>
    );
  }

  return null;
};

export let ConnectionOverview = ({ connection }: { connection: ConnectionDetail }) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let check = useCurrentConnection().connection.useCheckMutator();
  let configEntries = Object.entries(connection.config ?? {});

  return (
    <Stack>
      <StatusCallout connection={connection} />

      <Box
        title="Health"
        description="The gateway checks credentials on a schedule and after failures."
        rightActions={
          access.canWrite && connection.status != 'disabled' ? (
            <Button
              size="1"
              variant="outline"
              iconLeft={<RiRefreshLine />}
              loading={check.isLoading}
              success={check.isSuccess}
              onClick={() => check.mutate({})}
            >
              Check Now
            </Button>
          ) : undefined
        }
      >
        <Datalist
          variant="table"
          items={[
            { label: 'Status', value: <ConnectionStatusBadge connection={connection} /> },
            ...(connection.lastCheck?.message
              ? [
                  {
                    label: 'Last Error',
                    value: (
                      <Text size="2" color="red700">
                        {connection.lastCheck.message}
                      </Text>
                    )
                  }
                ]
              : []),
            {
              label: 'Last Checked',
              value: <When date={connection.lastCheck?.checkedAt ?? null} />
            },
            { label: 'Last Valid', value: <When date={connection.lastValidAt} /> },
            { label: 'Failures in a Row', value: formatCount(connection.consecutiveFailures) },
            { label: 'Next Check', value: <When date={connection.nextCheckAt} /> }
          ]}
        />
        <check.RenderError />
      </Box>

      <Box title="Routing">
        <Datalist
          variant="table"
          items={[
            { label: 'Priority', value: `${connection.priority} (higher is tried first)` },
            { label: 'Zero Data Retention', value: connection.features.zdr ? 'On' : 'Off' },
            {
              label: 'Pricing',
              value: (
                <Link to={links.connectionHref(connection.id, 'pricing')}>
                  {describePricingOverride(connection.pricingOverride)}
                </Link>
              )
            },
            {
              label: 'Models',
              value: (
                <Link to={links.connectionHref(connection.id, 'models')}>
                  {formatCount(connection.modelCount)}
                </Link>
              )
            }
          ]}
        />
      </Box>

      <Box title="Details">
        <Datalist
          variant="table"
          items={[
            { label: 'ID', value: <ID id={connection.id} /> },
            { label: 'Provider', value: connection.provider.name },
            { label: 'Key', value: <Mono>{connection.credentialHint ?? '—'}</Mono> },
            ...configEntries.map(([key, value]) => ({
              label: key,
              value: <Mono>{String(value)}</Mono>
            })),
            ...(connection.description
              ? [{ label: 'Description', value: connection.description }]
              : []),
            { label: 'Created', value: <RenderDate date={connection.createdAt} /> },
            { label: 'Updated', value: <RenderDate date={connection.updatedAt} /> }
          ]}
        />
      </Box>
    </Stack>
  );
};
