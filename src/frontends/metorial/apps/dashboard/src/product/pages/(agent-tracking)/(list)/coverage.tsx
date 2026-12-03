import { renderWithLoader } from '@metorial/data-hooks';
import { useCurrentInstance } from '@metorial/state';
import { AgentTrackingCoverage } from '../../../scenes/agentTracking/coverage';

export let AgentTrackingCoveragePage = () => {
  let instance = useCurrentInstance();

  return renderWithLoader({ instance })(({ instance }) => (
    <AgentTrackingCoverage key={instance.data.id} instanceId={instance.data.id} />
  ));
};
