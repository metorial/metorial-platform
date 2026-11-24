import {
  autoMetricsInterval,
  MetricTile,
  MetricTileGrid,
  type MetricsQuery
} from '@metorial/metrics-page';
import { useAiGatewayUsageBreakdown } from '@metorial/state';
import { Box } from '@metorial/ui-product';
import { formatCount } from '../common/format';
import { useGatewayRange } from '../common/filter/range';
import type { GatewayGuardrailAction } from '../common/filter/types';
import { useGatewayLinks } from '../common/links';
import { guardrailActionDescriptions, guardrailActionLabels } from './labels';

let lastWeek: MetricsQuery = {
  range: { type: 'preset', preset: '7d' },
  interval: autoMetricsInterval
};

let ActionTile = ({
  instanceId,
  action,
  range
}: {
  instanceId: string;
  action: GatewayGuardrailAction;
  range: { from: Date; to: Date };
}) => {
  let links = useGatewayLinks();
  let breakdown = useAiGatewayUsageBreakdown(instanceId, {
    from: range.from,
    to: range.to,
    guardrailAction: action
  });

  return (
    <MetricTile
      title={guardrailActionLabels[action]}
      value={breakdown.data ? formatCount(breakdown.data.total.requests) : undefined}
      context={guardrailActionDescriptions[action]}
      loading={!breakdown.data && !breakdown.error}
      error={breakdown.error ? 'Could not load' : undefined}
      href={links.requestsFor({ guardrailAction: action }, lastWeek)}
    />
  );
};

export let RecentGuardrailMatches = ({ instanceId }: { instanceId: string }) => {
  let range = useGatewayRange(lastWeek);

  return (
    <Box
      title="Last 7 Days"
      description="Requests where a guardrail matched. Open a tile to see the requests."
    >
      <MetricTileGrid>
        {(['block', 'redact', 'flag'] as const).map(action => (
          <ActionTile key={action} instanceId={instanceId} action={action} range={range} />
        ))}
      </MetricTileGrid>
    </Box>
  );
};
