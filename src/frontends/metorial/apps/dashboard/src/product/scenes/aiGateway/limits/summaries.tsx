import type {
  DashboardInstanceAiGatewayConfigGetOutput,
  DashboardInstanceAiGatewayTokensListQuery
} from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { useAiGatewayTokens } from '@metorial/state';
import { Button, Callout, Spacer, Text } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { formatLimit } from '../common/format';
import { tokenHref } from '../common/links';
import { LimitUsageBar } from '../common/limitUsageBar';
import { getClosestLimit, rankTokensByLimitUsage } from '../tokens/lib';
import { formatPlanLimitLabel } from './lib';

type GatewayConfig = DashboardInstanceAiGatewayConfigGetOutput;

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

let TokenRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;

  a {
    color: inherit;
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
  }
`;

export let PlanLimitsBox = ({ config }: { config: GatewayConfig }) => (
  <Box title="Plan Limits" description="Set by your Metorial plan">
    {config.planLimits.length ? (
      <Stack>
        {config.planLimits.map(limit => (
          <LimitUsageBar
            key={`${limit.metric}:${limit.intervalSeconds}`}
            label={formatPlanLimitLabel(limit)}
            limit={limit}
            showPercent
          />
        ))}
      </Stack>
    ) : (
      <Text size="2" color="gray600">
        Your plan sets no gateway limits.
      </Text>
    )}

    <Spacer size={14} />

    <Text size="1" color="gray600">
      The Metorial-billed spend cap only applies to models billed through Metorial. It doesn't
      limit traffic on your own provider keys.
    </Text>

    {config.billingRestriction && (
      <>
        <Spacer size={12} />
        <Callout color="red">
          Requests through Metorial's provider are paused
          {config.billingRestriction.reason ? `: ${config.billingRestriction.reason}` : '.'}
        </Callout>
      </>
    )}
  </Box>
);

let tokenLimitsQuery: DashboardInstanceAiGatewayTokensListQuery = {
  limit: 50,
  order: 'desc',
  status: 'active'
};

export let TokenLimitsBox = ({ instanceId }: { instanceId: string }) => {
  let ctx = useInstanceContext();
  let tokens = useAiGatewayTokens(instanceId, tokenLimitsQuery);

  return (
    <Box
      title="Token Limits"
      description="Recently created tokens with limits, closest to a limit first"
      rightActions={
        <Link
          to={Paths.instance.aiGateway.tokens(ctx.organization, ctx.project, ctx.instance)}
        >
          <Button as="span" size="1" variant="outline">
            View Tokens
          </Button>
        </Link>
      }
    >
      {renderWithLoader({ tokens })(({ tokens }) => {
        let ranked = rankTokensByLimitUsage(tokens.data.items);

        if (!ranked.length) {
          return (
            <Text size="2" color="gray600">
              No active tokens have their own limits.
            </Text>
          );
        }

        return (
          <Stack>
            {ranked.map(token => {
              let limit = getClosestLimit(token.limits)!;

              return (
                <TokenRow key={token.id}>
                  <LimitUsageBar
                    limit={limit}
                    showPercent
                    label={
                      <Link to={tokenHref(ctx, token.id)}>
                        <Text as="span" size="2" weight="strong">
                          {token.name}
                        </Text>
                        <Text as="span" size="1" color="gray600">
                          {' · '}
                          {formatLimit(limit)}
                        </Text>
                      </Link>
                    }
                  />
                </TokenRow>
              );
            })}
          </Stack>
        );
      })}
    </Box>
  );
};
