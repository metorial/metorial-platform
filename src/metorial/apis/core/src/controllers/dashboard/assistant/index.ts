import { Controller } from '@metorial/rest';
import { assistantHandlers } from './assistants';
import { assistantConversationHandlers } from './conversations';
import { assistantFileHandlers } from './files';
import { assistantMessageHandlers } from './messages';
import { assistantPreferenceHandlers } from './preferences';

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
    ...assistantMessageHandlers
  }
);
