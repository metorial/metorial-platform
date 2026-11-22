import { Paths } from '@metorial/frontend-config';
import { AssistantStartScene } from '@metorial/scene-assistant';
import {
  metorialAssistantSlug,
  useCurrentInstance,
  useCurrentOrganization,
  useDashboardAgentEnabled
} from '@metorial/state';
import { useNavigate } from 'react-router-dom';

export let AssistantPage = () => {
  let navigate = useNavigate();
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let enabled = useDashboardAgentEnabled();

  return (
    <AssistantStartScene
      enabled={enabled}
      assistantSlug={metorialAssistantSlug}
      description="Ask Metorial Agent to look things up or make changes across your workspace."
      showBrandIcon
      onOpenConversation={(conversationId, state) => {
        if (!organization.data || !instance.data) return;

        navigate(
          Paths.instance.assistantConversation(
            organization.data,
            instance.data.project,
            instance.data,
            conversationId
          ),
          { state }
        );
      }}
    />
  );
};
