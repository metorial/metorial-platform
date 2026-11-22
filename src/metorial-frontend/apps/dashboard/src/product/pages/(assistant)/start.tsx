import { Paths } from '@metorial/frontend-config';
import { AssistantStartScene } from '@metorial/scene-assistant';
import { Button } from '@metorial/ui';
import {
  metorialAssistantSlug,
  useCurrentInstance,
  useCurrentOrganization,
  useDashboardAgentEnabled
} from '@metorial/state';
import { Link, useNavigate } from 'react-router-dom';
import { useAssistantProjectNavigation } from './_navigation';

export let AssistantPage = () => {
  let navigate = useNavigate();
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let enabled = useDashboardAgentEnabled();
  let navigation = useAssistantProjectNavigation();

  return (
    <AssistantStartScene
      enabled={enabled}
      assistantSlug={metorialAssistantSlug}
      description="Ask Metorial Agent to look things up or make changes across your workspace."
      showBrandIcon
      footer={
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          <Link to={navigation.projectsHref}>
            <Button size="2" as="span" variant="outline">
              Projects
            </Button>
          </Link>

          <Link to={navigation.conversationsHref}>
            <Button size="2" as="span" variant="outline">
              Conversations
            </Button>
          </Link>
        </div>
      }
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
