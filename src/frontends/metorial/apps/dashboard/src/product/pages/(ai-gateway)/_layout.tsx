import { Outlet } from 'react-router-dom';
import { GatewayFeatureGate, GatewayGate } from '../../scenes/aiGateway/common/layout';

export let AiGatewayLayout = () => (
  <GatewayGate>
    <Outlet />
  </GatewayGate>
);

export let AiGatewayCachingGate = () => (
  <GatewayFeatureGate feature="caching">
    <Outlet />
  </GatewayFeatureGate>
);

export let AiGatewayGuardrailsGate = () => (
  <GatewayFeatureGate feature="guardrails">
    <Outlet />
  </GatewayFeatureGate>
);

export let AiGatewayExportsGate = () => {
  return (
    <GatewayFeatureGate feature="exportsOrDrains">
      <Outlet />
    </GatewayFeatureGate>
  );
};
