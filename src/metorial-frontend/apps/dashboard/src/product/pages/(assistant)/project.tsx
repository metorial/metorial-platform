import { AssistantProjectScene } from '@metorial/scene-assistant';
import { useDashboardAgentEnabled } from '@metorial/state';
import { useAssistantProjectNavigation } from './_navigation';

export let AssistantProjectPage = () => {
  let enabled = useDashboardAgentEnabled();
  let navigation = useAssistantProjectNavigation();

  return <AssistantProjectScene enabled={enabled} navigation={navigation} />;
};
