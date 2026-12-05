import { useAiGatewayModel, useAiGatewayRoutePreview } from '@metorial/state';
import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useGatewayAccess } from '../common/access';
import { useAllProviderConnections } from '../connections/data';

export let useModelSlug = () => {
  let { lab, model } = useParams();
  return lab && model ? `${lab}/${model}` : null;
};

export let useCurrentModel = () => {
  let access = useGatewayAccess();
  let slug = useModelSlug();
  let model = useAiGatewayModel(access.instanceId, slug);

  return { access, slug, model };
};

export let useModelRoutePreview = (modelSlug: string) => {
  let access = useGatewayAccess();
  let connections = useAllProviderConnections(access.instanceId);
  let preview = useAiGatewayRoutePreview(access.instanceId, { model: modelSlug });

  let routingKey =
    connections.data && access.config.data
      ? [
          access.config.data.settings.metorialModels.enabled,
          ...connections.data.items.map(c => `${c.id}:${c.status}:${c.priority}`)
        ].join(',')
      : null;
  let lastRoutingKey = useRef(routingKey);

  // The preview loader isn't linked to connections or gateway settings, so adding a key or
  // turning Metorial billing on elsewhere on the page would otherwise leave it stale.
  useEffect(() => {
    if (!routingKey) return;
    if (lastRoutingKey.current && lastRoutingKey.current != routingKey) preview.refetch();
    lastRoutingKey.current = routingKey;
  }, [routingKey]);

  return preview;
};
