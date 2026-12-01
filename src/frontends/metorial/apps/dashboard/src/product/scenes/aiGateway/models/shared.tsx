import { useAiGatewayModel } from '@metorial/state';
import { useParams } from 'react-router-dom';
import { useGatewayAccess } from '../common/access';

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
