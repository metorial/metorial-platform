import { AssistantProjectsScene } from '@metorial/scene-assistant';
import { useDashboardAgentEnabled } from '@metorial/state';
import { useAssistantProjectNavigation } from './_navigation';

export let AssistantProjectsPage = () => {
  let enabled = useDashboardAgentEnabled();
  let navigation = useAssistantProjectNavigation();

  return <AssistantProjectsScene enabled={enabled} navigation={navigation} />;
};
