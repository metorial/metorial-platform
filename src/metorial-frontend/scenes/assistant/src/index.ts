import { dynamicComponent } from '@metorial/dynamic-component';
import type { SkillStartInput as _SkillStartInput } from './components/skillStartInput';

export { AgentOrb, type AgentOrbState, type AgentOrbVariant } from './components/agentOrb';
export { AgentPreferencesMenu } from './components/header';
export { useAgentPreferences } from './components/preferences';
export { AssistantTurnPreview } from './components/transcript';
export * from './scenes';

export let SkillAssistantDock = dynamicComponent(() =>
  import('./components/skillAssistantDock').then(m => m.SkillAssistantDock)
);

export let SkillStartInput = dynamicComponent<Parameters<typeof _SkillStartInput>>(() =>
  import('./components/skillStartInput').then(m => m.SkillStartInput)
);
export type { AssistantProjectNavigation } from './lib/projectNavigation';
