import { AssistantConversationsScene } from '@metorial/scene-assistant';
import { useDashboardAgentEnabled } from '@metorial/state';
import { useAssistantProjectNavigation } from './_navigation';

export let AssistantConversationsPage = () => {
  let enabled = useDashboardAgentEnabled();
  let navigation = useAssistantProjectNavigation();

  return <AssistantConversationsScene enabled={enabled} navigation={navigation} />;
};
