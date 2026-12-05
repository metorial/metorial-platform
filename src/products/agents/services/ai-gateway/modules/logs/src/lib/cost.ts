import type { InferenceLogCost, InferenceLogDocument } from '@mtsrc/ai-gateway-store';

export let splitLogCost = (
  log: Pick<InferenceLogDocument, 'billedCost' | 'route' | 'virtualModel'>
): InferenceLogCost => {
  let billedUsd = log.billedCost?.totalUsd ?? 0;
  let decision = log.virtualModel?.decision;
  let decisionUsd = decision?.costUsd ?? 0;

  let routeIsPlatform = log.route?.connectionOwner == 'platform';
  let decisionIsPlatform = decision?.source == 'platform';

  return {
    totalUsd: billedUsd + decisionUsd,
    customerUsd: (routeIsPlatform ? 0 : billedUsd) + (decisionIsPlatform ? 0 : decisionUsd),
    metorialUsd: (routeIsPlatform ? billedUsd : 0) + (decisionIsPlatform ? decisionUsd : 0),
    decisionUsd
  };
};
