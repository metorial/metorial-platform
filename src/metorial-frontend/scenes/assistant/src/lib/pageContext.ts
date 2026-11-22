export type AssistantPageContext = {
  page: {
    path: string;
    title?: string;
    resource?: { type: string; id: string };
  };
};

let maxTitleLength = 200;

let resourceTypeBySegment: Record<string, string> = {
  callback: 'callback',
  chat: 'chat',
  'chat-connection': 'chat_connection',
  'chat-event': 'chat_event',
  'chat-instance': 'chat_instance',
  'custom-provider': 'custom_provider',
  event: 'event',
  'event-delivery': 'event_delivery',
  'event-destination': 'event_destination',
  'incoming-webhook': 'incoming_webhook',
  integration: 'integration',
  'integration-instance': 'integration_instance',
  provider: 'provider',
  'provider-auth-error': 'provider_auth_error',
  'provider-auth-event': 'provider_auth_event',
  'provider-error': 'provider_error',
  'provider-issue': 'provider_issue',
  'provider-session': 'provider_session',
  skill: 'skill',
  'skill-group': 'skill_group',
  'skill-marketplace': 'skill_marketplace',
  'skill-template': 'skill_template',
  'webhook-registration': 'webhook_registration'
};

let deploymentListSegments = new Set(['configs', 'auth-configs', 'config-vaults']);

export let getPageResource = (pathname: string): { type: string; id: string } | undefined => {
  let segments = pathname.split('/').filter(Boolean);

  for (let index = 0; index < segments.length - 1; index++) {
    let segment = segments[index]!;
    let next = segments[index + 1]!;

    if (segment == 'configurations') {
      let id = segments[index + 2];

      if (next == 'config' && id) return { type: 'provider_config', id };
      if (next == 'auth-config' && id) return { type: 'provider_auth_config', id };
      if (!deploymentListSegments.has(next)) return { type: 'provider_deployment', id: next };

      continue;
    }

    let type = resourceTypeBySegment[segment];
    if (type) return { type, id: next };
  }

  return undefined;
};

export let getAssistantPageContext = (
  location: { pathname: string } = window.location,
  title: string = document.title
): AssistantPageContext => {
  let trimmedTitle = title.trim().slice(0, maxTitleLength);
  let resource = getPageResource(location.pathname);

  return {
    page: {
      path: location.pathname,
      ...(trimmedTitle ? { title: trimmedTitle } : {}),
      ...(resource ? { resource } : {})
    }
  };
};
