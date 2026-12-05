import { PageHeader } from '@metorial/layout';
import { MetricTile } from '@metorial/metrics-page';
import { Callout } from '@metorial/ui';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { useGatewayRangeParams } from '../common/filter/range';
import { GatewayContentLayout } from '../common/layout';
import { OverviewMetrics } from './metrics';
import { OverviewSetup } from './setup';
import { useGatewayTraffic } from './traffic';

export let gatewayDocsUrl = 'https://metorial.com/docs/ai-gateway';

let SkeletonGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 12px;
`;

let MetricsSkeleton = () => (
  <SkeletonGrid>
    {['Spend', 'Requests', 'Tokens', 'Error Rate', 'Avg Duration'].map(title => (
      <MetricTile key={title} title={title} loading />
    ))}
  </SkeletonGrid>
);

export let AiGatewayOverview = () => {
  let ctx = useInstanceContext();
  let access = useGatewayAccess();
  let config = access.config;
  let traffic = useGatewayTraffic(access.instanceId, config);
  let [query, setQuery] = useGatewayRangeParams({ defaultPreset: '24h' });

  let body = (() => {
    if (!access.instanceId || !config.data) {
      return config.error ? (
        <Callout color="red">The gateway configuration could not be loaded.</Callout>
      ) : (
        <MetricsSkeleton />
      );
    }

    if (traffic == 'loading') return <MetricsSkeleton />;

    if (traffic == 'empty') {
      return (
        <OverviewSetup
          instanceId={access.instanceId}
          config={config.data}
          canWrite={access.canWrite}
        />
      );
    }

    return (
      <OverviewMetrics
        instanceId={access.instanceId}
        config={config.data}
        query={query}
        onQueryChange={setQuery}
        canReadLogs={access.canReadLogs}
      />
    );
  })();

  return (
    <GatewayContentLayout>
      <PageHeader
        title="AI Gateway"
        description="Optimize, govern, and track your AI usage across providers."
      />

      {body}
    </GatewayContentLayout>
  );
};
