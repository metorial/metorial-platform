import { renderWithLoader } from '@metorial/data-hooks';
import {
  metorialAssistantSlug,
  useAssistant,
  useCreateConversation,
  useCurrentInstance,
  useCurrentOrganization,
  useDashboardAgentEnabled,
  useMetorialAssistantEnabled
} from '@metorial/state';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import {
  AssistantHero,
  Column,
  Dock,
  getAgentShortName,
  ScrollArea,
  Stage,
  useAgentPreferences,
  useDensity,
  type AssistantConversationNavigationState,
  type AssistantModelOption,
  type AssistantSuggestion,
  type PickedSkill,
  type SkillChipItem
} from '../components';
import { useAttachmentUploads } from '../lib/useAttachmentUploads';

let HeroColumn = styled(Column)`
  min-height: 100%;
  display: flex;
  flex-direction: column;
`;

let Footer = styled.div`
  padding-bottom: 24px;
`;

let defaultSuggestions: AssistantSuggestion[] = [
  {
    id: 'provider-errors',
    label: 'Summarize provider errors',
    prompt: 'Summarize the most important provider errors in this instance.'
  },
  {
    id: 'configuration-review',
    label: 'Review configuration',
    prompt: 'Review this instance configuration and suggest the most useful next steps.'
  },
  {
    id: 'find-files',
    label: 'Find relevant files',
    prompt: 'Find the most relevant files and recent changes for the issue I am investigating.'
  }
];

let noop = () => {};
let resolved = async () => {};

type AssistantStartSceneProps = {
  enabled?: boolean;
  assistantSlug?: string;
  assistantProjectId?: string;
  layout?: 'page' | 'embedded';
  showBrandIcon?: boolean;
  fullWidth?: boolean;
  footer?: React.ReactNode;
  showHeader?: boolean;
  title?: string;
  description?: string;
  suggestions?: AssistantSuggestion[];
  conversationInput?: Record<string, unknown>;
  onOpenConversation: (
    conversationId: string,
    state: AssistantConversationNavigationState
  ) => void;
};

let AssistantStartSceneInner = (p: AssistantStartSceneProps) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let assistant = useAssistant(
    organization.data?.id,
    instance.data?.id,
    p.assistantSlug ?? metorialAssistantSlug
  );
  let createConversation = useCreateConversation();
  let preferences = useAgentPreferences();
  let stageRef = useRef<HTMLDivElement | null>(null);
  let composerRef = useRef<HTMLTextAreaElement | null>(null);
  let density = useDensity(stageRef);

  let [draft, setDraft] = useState('');
  let [selectedModelId, setSelectedModelId] = useState<string>();
  let [selectedSkills, setSelectedSkills] = useState<SkillChipItem[]>([]);
  let [createdConversationId, setCreatedConversationId] = useState<string | null>(null);
  let supportsContext = (p.assistantSlug ?? metorialAssistantSlug) == metorialAssistantSlug;
  let uploads = useAttachmentUploads({ conversationId: null });

  let modelOptions = useMemo<AssistantModelOption[]>(
    () =>
      assistant.data?.availableModels.map(model => ({
        id: model.id,
        label: model.name,
        description: model.provider.name
      })) ?? [],
    [assistant.data?.availableModels]
  );

  useEffect(() => {
    let defaultModelId = assistant.data?.defaultModel?.id;
    if (defaultModelId) setSelectedModelId(current => current ?? defaultModelId);
  }, [assistant.data?.defaultModel?.id]);

  let agentName = assistant.data?.name ?? 'Assistant';
  let agentSlug = assistant.data?.slug ?? p.assistantSlug ?? metorialAssistantSlug;

  let start = async (text: string, withAttachments = true) => {
    let prompt = text.trim();
    let hasAttachments = withAttachments && supportsContext && uploads.items.length > 0;
    if ((!prompt && !hasAttachments) || !organization.data || !instance.data) return;
    if (!assistant.data) return;

    let conversationId = createdConversationId;
    if (!conversationId) {
      let skillIds = supportsContext ? selectedSkills.map(skill => skill.skillId) : [];
      let [conversation] = await createConversation.mutate({
        organizationId: organization.data.id,
        instanceId: instance.data.id,
        assistantId: assistant.data.id,
        assistantProjectId: p.assistantProjectId,
        input: skillIds.length
          ? { ...p.conversationInput, skill_ids: skillIds }
          : p.conversationInput
      });
      if (!conversation) return;

      conversationId = conversation.id;
      setCreatedConversationId(conversation.id);
    }

    let initialAttachments = hasAttachments
      ? await uploads.registerPending(conversationId)
      : [];
    if (!initialAttachments) return;

    setDraft('');
    uploads.clear();
    p.onOpenConversation(conversationId, {
      initialPrompt: prompt,
      initialModelId: selectedModelId,
      initialAttachments
    });
  };

  let pickSkill = (skill: PickedSkill) =>
    setSelectedSkills(current =>
      current.some(item => item.skillId == skill.id)
        ? current
        : [...current, { skillId: skill.id, name: skill.name, available: true }]
    );

  return renderWithLoader({ organization, instance, assistant })(() => (
    <Stage ref={stageRef}>
      <ScrollArea>
        <HeroColumn $density={density}>
          {(p.showHeader ?? true) && (
            <AssistantHero
              title={p.title}
              description={p.description}
              agentName={agentName}
              agentSlug={agentSlug}
              orbVariant={preferences.orbVariant}
              suggestions={p.suggestions ?? defaultSuggestions}
              disabled={createConversation.isLoading}
              onSelectSuggestion={suggestion => void start(suggestion.prompt, false)}
            />
          )}
          {p.footer && <Footer>{p.footer}</Footer>}
        </HeroColumn>
      </ScrollArea>

      <Dock
        ref={composerRef}
        density={density}
        agentName={getAgentShortName(agentName)}
        agentSlug={agentSlug}
        orbVariant={preferences.orbVariant}
        orbState={createConversation.isLoading ? 'working' : 'idle'}
        queue={[]}
        onEditQueued={noop}
        onSendNowQueued={resolved}
        onRemoveQueued={resolved}
        todos={null}
        turnId={null}
        turnStatus={null}
        question={null}
        questionSubmitting={false}
        onAnswer={noop}
        draft={draft}
        onDraftChange={setDraft}
        composerMode="empty"
        submitting={createConversation.isLoading}
        stopping={false}
        onSend={() => void start(draft)}
        onStop={noop}
        modelOptions={modelOptions}
        selectedModelId={selectedModelId}
        onSelectModel={setSelectedModelId}
        attachments={
          supportsContext
            ? {
                items: uploads.items,
                errors: uploads.errors,
                onAddFiles: uploads.addFiles,
                onRemove: uploads.remove,
                onDismissErrors: uploads.dismissErrors,
                disabled: createConversation.isLoading
              }
            : undefined
        }
        skills={
          supportsContext
            ? {
                selected: selectedSkills,
                onPick: pickSkill,
                onRemove: skillId =>
                  setSelectedSkills(current =>
                    current.filter(skill => skill.skillId != skillId)
                  ),
                disabled: createConversation.isLoading || !!createdConversationId
              }
            : undefined
        }
      />
    </Stage>
  ));
};

export let AssistantStartScene = (p: AssistantStartSceneProps) => {
  let projectAssistantEnabled = useMetorialAssistantEnabled();
  let dashboardAgentEnabled = useDashboardAgentEnabled();
  let isDashboardAgent = (p.assistantSlug ?? metorialAssistantSlug) == metorialAssistantSlug;
  let enabled =
    p.enabled ?? (isDashboardAgent ? dashboardAgentEnabled : projectAssistantEnabled);
  if (!enabled) return null;

  return <AssistantStartSceneInner {...p} />;
};
