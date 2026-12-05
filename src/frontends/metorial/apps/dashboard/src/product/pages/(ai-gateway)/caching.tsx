import { PageHeader } from '@metorial/layout';
import { GatewayCaching, PurgeCacheButton } from '../../scenes/aiGateway/caching/gatewayCaching';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';

export let AiGatewayCachingPage = () => (
  <GatewayContentLayout>
    <PageHeader
      title="Caching"
      description="Serve repeated requests from cache to cut cost and latency."
      actions={<PurgeCacheButton />}
    />

    <GatewayCaching />
  </GatewayContentLayout>
);
