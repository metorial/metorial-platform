import {
  useAssistantProject,
  useCurrentInstance,
  useCurrentOrganization
} from '@metorial/state';
import { theme, type MenuProps } from '@metorial/ui';
import { RiFolder3Line, RiFolderTransferLine } from '@remixicon/react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { AssistantProjectNavigation } from '../lib/projectNavigation';
import { showMoveConversationModal } from './moveConversationDialog';

let Crumb = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 0 1 auto;
  font-size: 13px;
  color: ${theme.colors.gray700};

  svg {
    flex: none;
    width: 14px;
    height: 14px;
    color: ${theme.colors.gray600};
  }

  a {
    color: inherit;
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  a:hover {
    color: ${theme.colors.foreground};
  }
`;

let Separator = styled.span`
  color: ${theme.colors.gray500};
`;

export let ConversationProjectCrumb = (p: {
  projectId: string | null;
  navigation?: AssistantProjectNavigation;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let project = useAssistantProject(organization.data?.id, instance.data?.id, p.projectId);
  if (!p.projectId) return null;

  let name = project.data?.name ?? 'Project';

  return (
    <>
      <Crumb>
        <RiFolder3Line />
        {p.navigation ? (
          <Link to={p.navigation.getProjectHref(p.projectId)}>{name}</Link>
        ) : (
          <span>{name}</span>
        )}
      </Crumb>
      <Separator>/</Separator>
    </>
  );
};

export let getConversationProjectMenuItems = (p: {
  conversationId: string;
  projectId: string | null;
}): MenuProps['items'] => [
  {
    id: 'move_project',
    label: p.projectId ? 'Move to Project' : 'Add to Project',
    icon: <RiFolderTransferLine size={14} />,
    onClick: () =>
      showMoveConversationModal({
        conversationId: p.conversationId,
        currentProjectId: p.projectId
      })
  }
];
