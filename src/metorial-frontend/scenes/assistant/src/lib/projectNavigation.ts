export type AssistantProjectNavigation = {
  projectsHref: string;
  conversationsHref: string;
  slackHref?: string;
  getProjectHref: (projectId: string) => string;
  getConversationHref: (conversationId: string) => string;
};
