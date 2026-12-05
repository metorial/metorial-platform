import { Navigate } from 'react-router-dom';
import { useGatewayLinks } from '../../../scenes/aiGateway/common/links';
import { useModelSlug } from '../../../scenes/aiGateway/models/shared';

export let AiGatewayModelSubPageRedirect = () => {
  let links = useGatewayLinks();
  let slug = useModelSlug();

  return <Navigate replace to={links.modelHref(slug)} />;
};
