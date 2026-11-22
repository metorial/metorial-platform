import { Controller } from '@metorial/rest';
import { assistantHandlers } from './assistants';
import { assistantAttachmentHandlers } from './attachments';
import { assistantConversationHandlers } from './conversations';
import { assistantFileHandlers } from './files';
import { assistantMessageHandlers } from './messages';
import { assistantPreferenceHandlers } from './preferences';
import { assistantSkillHandlers } from './skills';

export let dashboardAssistantController = Controller.create(
  {
    name: 'Assistants',
    description: 'Assistant and conversation endpoints'
  },
  {
    ...assistantHandlers,
    ...assistantPreferenceHandlers,
    ...assistantFileHandlers,
    ...assistantConversationHandlers,
    ...assistantAttachmentHandlers,
    ...assistantSkillHandlers,
    ...assistantMessageHandlers
  }
);
