import {
  useAssistantProject,
  useCurrentInstance,
  useCurrentOrganization
} from '@metorial/state';
import { Button, Text, theme } from '@metorial/ui';
import { RiFolder3Line } from '@remixicon/react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { AssistantProjectNavigation } from '../lib/projectNavigation';
import { showMoveConversationModal } from './moveConversationDialog';

let Bar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  background: ${theme.colors.gray200};
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
`;

let ProjectLabel = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: ${theme.colors.foreground};

  svg {
    flex: 0 0 auto;
    width: 16px;
    height: 16px;
  }
`;

let ProjectLink = styled(Link)`
  font-size: 13px;
  font-weight: 600;
  color: ${theme.colors.foreground};
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &:hover {
    text-decoration: underline;
  }
`;

export let ConversationProjectBar = (p: {
  conversationId: string;
  projectId: string | null;
  navigation?: AssistantProjectNavigation;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let project = useAssistantProject(organization.data?.id, instance.data?.id, p.projectId);
  let projectName = project.data?.name ?? 'Project';

  return (
    <Bar>
      <ProjectLabel>
        <RiFolder3Line />

        {p.projectId ? (
          p.navigation ? (
            <ProjectLink to={p.navigation.getProjectHref(p.projectId)}>
              {projectName}
            </ProjectLink>
          ) : (
            <Text size="2">{projectName}</Text>
          )
        ) : (
          <Text size="2">Not in a project</Text>
        )}
      </ProjectLabel>

      <Button
        type="button"
        size="1"
        variant="outline"
        onClick={() =>
          showMoveConversationModal({
            conversationId: p.conversationId,
            currentProjectId: p.projectId
          })
        }
      >
        {p.projectId ? 'Move Conversation' : 'Add To Project'}
      </Button>
    </Bar>
  );
};
