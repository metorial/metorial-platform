import { Navigate, useLocation } from 'react-router-dom';
import { useGatewayLinks } from '../../../scenes/aiGateway/common/links';
import { useCurrentVirtualModel } from '../../../scenes/aiGateway/virtualModels/shared';

let VirtualModelRedirect = ({ panel }: { panel?: 'history' | 'settings' }) => {
  let location = useLocation();
  let base = location.pathname.replace(/\/[^/]+\/?$/, '');
  let search = new URLSearchParams(location.search);
  if (panel) search.set('panel', panel);
  let query = search.toString();

  return <Navigate replace to={`${base}${query ? `?${query}` : ''}`} />;
};

export let AiGatewayVirtualModelDefinitionRedirect = () => <VirtualModelRedirect />;

export let AiGatewayVirtualModelVersionsRedirect = () => (
  <VirtualModelRedirect panel="history" />
);

export let AiGatewayVirtualModelSettingsRedirect = () => (
  <VirtualModelRedirect panel="settings" />
);

export let AiGatewayVirtualModelInsightsRedirect = () => {
  let links = useGatewayLinks();
  let { virtualModel } = useCurrentVirtualModel();
  let id = virtualModel.data?.id;

  return id ? <Navigate replace to={links.requestsFor({ virtualModelId: [id] })} /> : null;
};
