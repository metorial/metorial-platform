import { AssistantConversationScene } from '@metorial/scene-assistant';
import { useDashboardAgentEnabled } from '@metorial/state';

export let AssistantConversationPage = () => {
  let enabled = useDashboardAgentEnabled();

  return (
    <AssistantConversationScene
      enabled={enabled}
      setRestrictHeight={restrict => (window as any).metorial_setRestrictHeight?.(restrict)}
    />
  );
};
