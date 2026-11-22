import type {
  DashboardInstanceConversationsSkillsAttachBody,
  DashboardInstanceConversationsSkillsListOutput
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { withAuth } from '../../user';

export type AssistantConversationSkill =
  DashboardInstanceConversationsSkillsListOutput['items'][number];

type ConversationScope = {
  organizationId: string;
  instanceId: string;
  assistantConversationId: string;
};

let skillListLimit = 100;

export let assistantConversationSkillsLoader = createLoader({
  name: 'assistantConversationSkills',
  parents: [],
  fetch: (i: ConversationScope) =>
    withAuth(sdk =>
      sdk.assistant.conversations.skills.list(i.instanceId, i.assistantConversationId, {
        limit: skillListLimit,
        order: 'asc'
      })
    ),
  mutators: {}
});

export let useAssistantConversationSkills = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined
) => {
  return assistantConversationSkillsLoader.use(
    organizationId && instanceId && assistantConversationId
      ? { organizationId, instanceId, assistantConversationId }
      : null
  );
};

export let useAttachAssistantSkill = assistantConversationSkillsLoader.createExternalMutator(
  (i: ConversationScope & DashboardInstanceConversationsSkillsAttachBody) =>
    withAuth(sdk =>
      sdk.assistant.conversations.skills.attach(i.instanceId, i.assistantConversationId, {
        skillId: i.skillId
      })
    ),
  {
    disableToast: true
  }
);

export let useDetachAssistantSkill = assistantConversationSkillsLoader.createExternalMutator(
  (i: ConversationScope & { skillId: string }) =>
    withAuth(sdk =>
      sdk.assistant.conversations.skills.detach(
        i.instanceId,
        i.assistantConversationId,
        i.skillId
      )
    ),
  {
    disableToast: true
  }
);
