import { Paths } from '@metorial/frontend-config';
import type { AssistantProjectNavigation } from '@metorial/scene-assistant';
import { useCurrentInstance, useCurrentOrganization } from '@metorial/state';

export let useAssistantProjectNavigation = (): AssistantProjectNavigation => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let project = instance.data?.project;

  return {
    projectsHref: Paths.instance.assistantProjects(organization.data, project, instance.data),
    conversationsHref: Paths.instance.assistantConversations(
      organization.data,
      project,
      instance.data
    ),
    slackHref: Paths.instance.slack(organization.data, project, instance.data),
    getProjectHref: projectId =>
      Paths.instance.assistantProject(organization.data, project, instance.data, projectId),
    getConversationHref: conversationId =>
      Paths.instance.assistantConversation(
        organization.data,
        project,
        instance.data,
        conversationId
      )
  };
};
