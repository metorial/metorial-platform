import { dashboardAssistant } from './dashboard/assistant';
import { explorerAssistant } from './explorer/assistant';
import { skillsAssistant } from './skillEditor/assistant';
import { testAssistant } from './test/assistant';

export * from './dashboard/assistant';
export * from './explorer/assistant';
export * from './skillEditor/assistant';

export let assistants = {
  dashboard: dashboardAssistant,
  explorer: explorerAssistant,
  skills: skillsAssistant,
  test: testAssistant
};
