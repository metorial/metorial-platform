export type AssistantProjectNavigation = {
  projectsHref: string;
  conversationsHref: string;
  getProjectHref: (projectId: string) => string;
  getConversationHref: (conversationId: string) => string;
};
