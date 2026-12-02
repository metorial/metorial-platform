import type { DashboardInstanceAiGatewayConfigGetOutput } from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { aiGatewayLimitsLoader } from '@metorial/state';
import { Button, Callout, Spacer, Text } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { formatLimit } from '../common/format';
import { tokenHref } from '../common/links';
import { LimitUsageBar } from '../common/limitUsageBar';
import { rankLimitsByUsage } from '../tokens/lib';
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

export let TokenLimitsBox = ({ instanceId }: { instanceId: string }) => {
  let ctx = useInstanceContext();
  let query = useMemo(
    () => ({ instanceId, scope: 'token' as const, limit: 100, order: 'desc' as const }),
    [instanceId]
  );
  let limits = aiGatewayLimitsLoader.use(query);

  return (
    <Box
      title="Token Limits"
      description="Token limits, closest to being reached first"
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
      {renderWithLoader({ limits })(({ limits }) => {
        let ranked = rankLimitsByUsage(limits.data.items);

        if (!ranked.length) {
          return (
            <Text size="2" color="gray600">
              No tokens have their own limits.
            </Text>
          );
        }

        return (
          <Stack>
            {ranked.map(limit => (
              <TokenRow key={limit.id}>
                <LimitUsageBar
                  limit={limit}
                  showPercent
                  label={
                    limit.token ? (
                      <Link to={tokenHref(ctx, limit.token.id)}>
                        <Text as="span" size="2" weight="strong">
                          {limit.token.name}
                        </Text>
                        <Text as="span" size="1" color="gray600">
                          {' · '}
                          {formatLimit(limit)}
                        </Text>
                      </Link>
                    ) : (
                      formatLimit(limit)
                    )
                  }
                />
              </TokenRow>
            ))}
          </Stack>
        );
      })}
    </Box>
  );
};
