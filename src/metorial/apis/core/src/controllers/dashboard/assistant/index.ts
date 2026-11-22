import { Controller } from '@metorial/rest';
import { assistantHandlers } from './assistants';
import { assistantAttachmentHandlers } from './attachments';
import { assistantConversationHandlers } from './conversations';
import { assistantMemoryHandlers } from './memories';
import { assistantMessageHandlers } from './messages';
import { assistantPreferenceHandlers } from './preferences';
import { assistantProjectHandlers } from './projects';
import { assistantQueueHandlers } from './queue';
import { assistantSkillHandlers } from './skills';

export let dashboardAssistantController = Controller.create(
  {
    name: 'Assistants',
    description: 'Assistant and conversation endpoints'
  },
  {
    ...assistantHandlers,
    ...assistantPreferenceHandlers,
    ...assistantMemoryHandlers,
    ...assistantConversationHandlers,
    ...assistantAttachmentHandlers,
    ...assistantSkillHandlers,
    ...assistantProjectHandlers,
    ...assistantMessageHandlers,
    ...assistantQueueHandlers
  }
);
