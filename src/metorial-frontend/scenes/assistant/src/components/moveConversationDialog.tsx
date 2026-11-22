import {
  useAssistantProjects,
  useConversation,
  useCurrentInstance,
  useCurrentOrganization
} from '@metorial/state';
import { renderWithLoader } from '@metorial/data-hooks';
import { Button, Dialog, Select, showModal, Text } from '@metorial/ui';
import { useState } from 'react';
import { filterVisibleProjects } from '../lib/projectRules';

let projectChoiceLimit = 50;
let noProjectId = 'none';

let MoveConversationForm = (p: {
  conversationId: string;
  currentProjectId: string | null;
  close: () => void;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let projects = useAssistantProjects(organization.data?.id, instance.data?.id, {
    limit: projectChoiceLimit,
    order: 'asc'
  });
  let conversation = useConversation(
    organization.data?.id,
    instance.data?.id,
    p.conversationId
  );
  let updateConversation = conversation.updateMutator();
  let [selectedId, setSelectedId] = useState(p.currentProjectId ?? noProjectId);

  return renderWithLoader({ projects })(({ projects }) => {
    let items = [
      { id: noProjectId, label: 'No Project' },
      ...filterVisibleProjects(projects.data.items).map(project => ({
        id: project.id,
        label: project.name
      }))
    ];
    let hasChanged = selectedId != (p.currentProjectId ?? noProjectId);

    return (
      <>
        <Select
          label="Project"
          value={selectedId}
          onChange={value => setSelectedId(value ?? noProjectId)}
          items={items}
        />

        {p.currentProjectId && selectedId == noProjectId && (
          <Text size="1" style={{ marginTop: 8 }}>
            The conversation keeps its messages and files, but loses access to the project's
            files, skills, memory and instructions.
          </Text>
        )}

        <updateConversation.RenderError />

        <Dialog.Actions>
          <Button
            type="button"
            variant="outline"
            disabled={updateConversation.isLoading}
            onClick={p.close}
          >
            Cancel
          </Button>

          <Button
            type="button"
            loading={updateConversation.isLoading}
            success={updateConversation.isSuccess}
            disabled={!hasChanged}
            onClick={async () => {
              let [res] = await updateConversation.mutate({
                assistantProjectId: selectedId == noProjectId ? null : selectedId
              });
              if (res) p.close();
            }}
          >
            Move Conversation
          </Button>
        </Dialog.Actions>
      </>
    );
  });
};

export let showMoveConversationModal = (p: {
  conversationId: string;
  currentProjectId: string | null;
}) =>
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={500}>
      <Dialog.Title>Move Conversation</Dialog.Title>

      <Dialog.Description>
        Move this conversation into a project, or out of its current one.
      </Dialog.Description>

      <MoveConversationForm
        conversationId={p.conversationId}
        currentProjectId={p.currentProjectId}
        close={close}
      />
    </Dialog.Wrapper>
  ));
