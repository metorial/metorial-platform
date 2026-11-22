import { AssistantConversationScene } from '@metorial/scene-assistant';
import { useDashboardAgentEnabled } from '@metorial/state';
import { useAssistantProjectNavigation } from './_navigation';

export let AssistantConversationPage = () => {
  let enabled = useDashboardAgentEnabled();
  let navigation = useAssistantProjectNavigation();

  return (
    <AssistantConversationScene
      enabled={enabled}
      projectNavigation={navigation}
      setRestrictHeight={restrict => (window as any).metorial_setRestrictHeight?.(restrict)}
    />
  );
};
