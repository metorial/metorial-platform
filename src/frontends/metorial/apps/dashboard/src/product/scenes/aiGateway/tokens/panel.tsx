import { renderWithLoader, renderWithPagination } from '@metorial/data-hooks';
import { MetricsSummary } from '@metorial/metrics-page';
import { useAiGatewayLimitAlerts, useAiGatewayToken } from '@metorial/state';
import {
  Button,
  confirm,
  Datalist,
  Flex,
  Panel,
  RenderDate,
  Spacer,
  Text,
  theme
} from '@metorial/ui';
import { Box, ID } from '@metorial/ui-product';
import { RiFileList3Line, RiLineChartLine } from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { useGatewayAccess } from '../common/access';
import { formatCount, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { GatewayStatusBadge, getTokenStatus } from '../common/statusBadge';
import { showTokenGuardrailsDialog } from '../guardrails/tokenGuardrailsDialog';
import { showLimitAlertDialog } from '../alerts/form';
import { AlertRowSummary } from '../alerts/summary';
import { LimitRecords, useOwnerLimits } from '../limits/limitRecords';
import { showEditTokenDialog } from './forms';
import {
  AllowedModels,
  type GatewayToken,
  TokenConsumer,
  tokenSpendQuery,
  useTokenUsage,
  useVirtualModelSlugs
} from './shared';

let Title = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
`;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
`;

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

let AlertList = styled.div`
  display: flex;
  flex-direction: column;

  & > * + * {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let guardrailActions = { block: 'Block', redact: 'Redact', flag: 'Flag' } as const;

let summarizeGuardrails = (guardrails: GatewayToken['guardrails']) => {
  if (!guardrails) return null;

  let parts = [
    guardrails.pii && `PII: ${guardrailActions[guardrails.pii.input]}`,
    guardrails.secrets && `Secrets: ${guardrailActions[guardrails.secrets.input]}`,
    guardrails.blockedTerms &&
      `Blocked terms: ${guardrailActions[guardrails.blockedTerms.input]} (${guardrails.blockedTerms.terms.length})`
  ].filter(Boolean);

  return parts.length ? parts.join(' · ') : 'Override with every check off';
};

let RevokeButton = ({ instanceId, token }: { instanceId: string; token: GatewayToken }) => {
  let revoke = useAiGatewayToken(instanceId, token.id).useRevokeMutator();

  return (
    <>
      <Button
        size="2"
        variant="outline"
        color="red"
        loading={revoke.isLoading}
        success={revoke.isSuccess}
        onClick={() =>
          confirm({
            title: `Revoke ${token.name}`,
            description:
              'Requests made with this token start failing right away. Its usage history stays. This cannot be undone.',
            confirmText: 'Revoke',
            onConfirm: () => revoke.mutate({})
          })
        }
      >
        Revoke
      </Button>
      <revoke.RenderError />
    </>
  );
};

let TokenAlerts = ({
  instanceId,
  token,
  canWrite
}: {
  instanceId: string;
  token: GatewayToken;
  canWrite: boolean;
}) => {
  let alerts = useAiGatewayLimitAlerts(instanceId, { tokenId: token.id, limit: 20 });
  let limits = useOwnerLimits(instanceId, { scope: 'token', tokenId: token.id });
  let hasLimits = (limits.data?.items.length ?? 0) > 0;

  return (
    <Box
      title="Alerts"
      description="Notify organization members before one of this token's limits is reached."
      rightActions={
        canWrite && hasLimits ? (
          <Button
            size="1"
            variant="outline"
            onClick={() =>
              showLimitAlertDialog({
                instanceId,
                prefill: { scope: 'token', tokenId: token.id, tokenName: token.name }
              })
            }
          >
            Add Alert
          </Button>
        ) : undefined
      }
    >
      {renderWithPagination(alerts, {
        emptyState: (
          <Text size="2" color="gray600">
            {hasLimits
              ? 'No alerts for this token.'
              : 'Add a limit to this token to set up alerts.'}
          </Text>
        )
      })(alerts => (
        <AlertList>
          {alerts.data.items.map(alert => (
            <AlertRowSummary key={alert.id} alert={alert} />
          ))}
        </AlertList>
      ))}
    </Box>
  );
};

let TokenDetails = ({ instanceId, token }: { instanceId: string; token: GatewayToken }) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let usage = useTokenUsage(instanceId, [token.id]);
  let virtualModelSlugs = useVirtualModelSlugs(instanceId);

  let status = getTokenStatus(token);
  let canEdit = access.canWrite && status != 'revoked';
  let totals = usage.byToken.get(token.id);
  let filter = { tokenId: [token.id] };
  let guardrailSummary = summarizeGuardrails(token.guardrails);
  let metadata = Object.entries(token.metadata);

  let editButton = canEdit ? (
    <Button
      size="1"
      variant="outline"
      onClick={() => showEditTokenDialog({ instanceId, token })}
    >
      Edit
    </Button>
  ) : undefined;

  return (
    <Stack>
      <MetricsSummary
        columns={3}
        loading={usage.isLoading}
        items={[
          {
            label: 'Requests · 30d',
            value: usage.isLoading
              ? '…'
              : formatCount(totals?.requests ?? 0, { compact: true })
          },
          {
            label: 'Spend · 30d',
            value: usage.isLoading ? '…' : formatUsd(totals?.costUsd ?? 0)
          },
          {
            label: 'Last Used',
            value: token.lastUsedAt ? formatRelativeTime(token.lastUsedAt) : 'Never',
            sub: token.lastUsedUserAgent ?? undefined
          }
        ]}
      />

      <Box title="Access" rightActions={editButton}>
        <Datalist
          items={[
            { label: 'ID', value: <ID id={token.id} /> },
            { label: 'Consumer', value: <TokenConsumer consumer={token.consumer} /> },
            {
              label: 'Models',
              value: (
                <AllowedModels
                  models={token.allowedModels}
                  virtualModelSlugs={virtualModelSlugs}
                />
              )
            },
            {
              label: 'Expires',
              value: token.expiresAt ? <RenderDate date={token.expiresAt} /> : 'Never'
            }
          ]}
        />
      </Box>

      <Box title="Limits">
        <LimitRecords
          instanceId={instanceId}
          owner={{ scope: 'token', tokenId: token.id }}
          canWrite={canEdit}
          emptyMessage="No token limits. Instance limits still apply."
          rowActions={limit => (
            <Button
              size="1"
              variant="outline"
              onClick={() =>
                showLimitAlertDialog({
                  instanceId,
                  prefill: {
                    scope: 'token',
                    tokenId: token.id,
                    tokenName: token.name,
                    limitId: limit.id
                  }
                })
              }
            >
              Add Alert
            </Button>
          )}
        />
      </Box>

      {access.guardrails && (
        <Box
          title="Guardrails"
          rightActions={
            canEdit ? (
              <Button
                size="1"
                variant="outline"
                onClick={() => showTokenGuardrailsDialog({ instanceId, tokenId: token.id })}
              >
                Edit Override
              </Button>
            ) : undefined
          }
        >
          <Text size="2" color={guardrailSummary ? undefined : 'gray600'}>
            {guardrailSummary ?? 'Uses the instance policy.'}
          </Text>
        </Box>
      )}

      <Box title="Metadata" description="Virtual model rules read these as token.metadata.*">
        {metadata.length ? (
          <Datalist
            items={metadata.map(([key, value]) => ({
              label: <Mono>{key}</Mono>,
              value: <Mono>{value}</Mono>
            }))}
          />
        ) : (
          <Text size="2" color="gray600">
            None
          </Text>
        )}
      </Box>

      <TokenAlerts instanceId={instanceId} token={token} canWrite={access.canWrite} />

      <Flex gap={8}>
        {access.canReadLogs && (
          <Link to={links.requestsFor(filter, tokenSpendQuery)}>
            <Button as="span" size="2" variant="outline" iconLeft={<RiFileList3Line />}>
              View Requests
            </Button>
          </Link>
        )}
        <Link to={links.usageFor(filter, tokenSpendQuery)}>
          <Button as="span" size="2" variant="outline" iconLeft={<RiLineChartLine />}>
            View Usage
          </Button>
        </Link>
      </Flex>
    </Stack>
  );
};

let TokenPanelBody = ({ instanceId, tokenId }: { instanceId: string; tokenId: string }) => {
  let access = useGatewayAccess();
  let token = useAiGatewayToken(instanceId, tokenId);
  let status = token.data ? getTokenStatus(token.data) : null;

  return (
    <>
      <Panel.Header
        actions={
          token.data && access.canWrite && status == 'active' ? (
            <RevokeButton instanceId={instanceId} token={token.data} />
          ) : undefined
        }
      >
        <Panel.Title>
          {token.data && status ? (
            <Title>
              {token.data.name}
              <GatewayStatusBadge status={status} />
            </Title>
          ) : (
            'Token'
          )}
        </Panel.Title>
        {token.data && (
          <Panel.Description>
            <Mono>{token.data.prefix}…</Mono> · created{' '}
            <RenderDate date={token.data.createdAt} format="date" />
          </Panel.Description>
        )}
      </Panel.Header>

      <Panel.Content>
        {renderWithLoader({ token })(({ token }) => (
          <TokenDetails instanceId={instanceId} token={token.data} />
        ))}
        <Spacer size={10} />
      </Panel.Content>
    </>
  );
};

export let TokenPanel = ({
  instanceId,
  tokenId,
  onClose
}: {
  instanceId: string;
  tokenId: string | null;
  onClose: () => void;
}) => (
  <Panel.Wrapper isOpen={!!tokenId} onOpenChange={open => !open && onClose()} width={720}>
    {tokenId && <TokenPanelBody instanceId={instanceId} tokenId={tokenId} />}
  </Panel.Wrapper>
);
