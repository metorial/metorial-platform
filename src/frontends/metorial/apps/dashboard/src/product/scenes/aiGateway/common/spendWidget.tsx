import { Paths } from '@metorial/frontend-config';
import {
  aiGatewayLimitsLoader,
  useCurrentInstance,
  useCurrentOrganization,
  useCurrentProject,
  useDashboardFlags
} from '@metorial/state';
import { Progress, theme } from '@metorial/ui';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { getAiGatewayFeatures } from './access';
import { formatPercent, type GatewayLimit } from './format';
import { formatUsage, getUsageLevel, getUsageRatio } from './limitUsageBar';

let Card = styled(Link)`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 10px 2px 12px;
  padding: 12px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.gray200};
  color: ${theme.colors.gray700};
  font-size: 12px;
  text-decoration: none;
  transition: border-color 0.15s ease;

  &:hover {
    border-color: ${theme.colors.gray500};
  }
`;

let Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

let Title = styled.strong`
  color: ${theme.colors.foreground};
  font-size: 13px;
  font-weight: 600;
`;

let levelColors = { normal: 'blue', warning: 'orange', danger: 'red' } as const;

export let findMonthlySpendLimit = (limits: GatewayLimit[] | null | undefined) =>
  (limits ?? [])
    .filter(limit => limit.metric == 'spend_usd' && limit.interval == '1mo')
    .sort((a, b) => (a.mode == b.mode ? 0 : a.mode == 'enforce' ? -1 : 1))[0];

export let GatewaySpendWidget = () => {
  let organization = useCurrentOrganization();
  let project = useCurrentProject();
  let instance = useCurrentInstance();
  let flags = useDashboardFlags();
  let features = getAiGatewayFeatures(
    flags.data?.flags as Record<string, unknown> | undefined
  );
  let instanceId = features.enabled && features.paid ? instance.data?.id : null;
  let query = useMemo(
    () =>
      instanceId
        ? { instanceId, scope: 'instance' as const, limit: 100, order: 'asc' as const }
        : null,
    [instanceId]
  );
  let limits = aiGatewayLimitsLoader.use(query);

  let limit = findMonthlySpendLimit(limits.data?.items);
  if (!features.enabled || !features.paid || !limit) return null;

  let month = (limit.windowStart ? new Date(limit.windowStart) : new Date()).toLocaleString(
    undefined,
    { month: 'short' }
  );

  return (
    <Card
      to={Paths.instance.aiGateway.limits(organization.data, project.data, instance.data)}
      aria-label="Gateway spend this month"
    >
      <Row>
        <Title>Gateway Spend</Title>
        <span>{month}</span>
      </Row>

      <Row>
        <span>{formatUsage(limit)}</span>
        {limit.used !== null && (
          <span>
            {formatPercent(getUsageRatio(limit.used, limit.amount), { precision: 0 })}
          </span>
        )}
      </Row>

      <Progress
        value={limit.used === null ? 0 : Math.max(0, limit.used)}
        max={limit.amount > 0 ? limit.amount : 1}
        color={
          limit.used === null ? 'gray' : levelColors[getUsageLevel(limit.used, limit.amount)]
        }
        aria-label="Gateway spend this month"
      />
    </Card>
  );
};
