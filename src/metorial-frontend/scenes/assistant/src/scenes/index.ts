import { dynamicComponent } from '@metorial/dynamic-component';
import type { AssistantConversationScene as _AssistantConversationScene } from './conversation';
import type {
  AssistantConversationsScene as _AssistantConversationsScene,
  AssistantProjectScene as _AssistantProjectScene,
  AssistantProjectsScene as _AssistantProjectsScene
} from './projects';
import type { SlackScene as _SlackScene } from './slack';
import type { AssistantStartScene as _AssistantStartScene } from './start';

export let AssistantConversationScene = dynamicComponent<
  Parameters<typeof _AssistantConversationScene>
>(() => import('./conversation').then(m => m.AssistantConversationScene));

export let AssistantStartScene = dynamicComponent<Parameters<typeof _AssistantStartScene>>(
  () => import('./start').then(m => m.AssistantStartScene)
);

export let AssistantProjectsScene = dynamicComponent<
  Parameters<typeof _AssistantProjectsScene>
>(() => import('./projects').then(m => m.AssistantProjectsScene));

export let AssistantProjectScene = dynamicComponent<Parameters<typeof _AssistantProjectScene>>(
  () => import('./projects').then(m => m.AssistantProjectScene)
);

export let AssistantConversationsScene = dynamicComponent<
  Parameters<typeof _AssistantConversationsScene>
>(() => import('./projects').then(m => m.AssistantConversationsScene));

export let SlackScene = dynamicComponent<Parameters<typeof _SlackScene>>(
  () => import('./slack').then(m => m.SlackScene)
);
