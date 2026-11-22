import { renderWithPagination } from '@metorial/data-hooks';
import {
  useAssistantProjects,
  useConversations,
  useCurrentInstance,
  useCurrentOrganization
} from '@metorial/state';
import { Text, theme } from '@metorial/ui';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { filterVisibleProjects } from '../lib/projectRules';
import type { AssistantProjectNavigation } from '../lib/projectNavigation';
import { ToolMetaChip } from './tools/shared';

let conversationPageSize = 25;
let projectLookupLimit = 50;

let Rows = styled.div`
  display: flex;
  flex-direction: column;
`;

let Row = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 4px;
  border-bottom: 1px solid ${theme.colors.gray400};
  color: ${theme.colors.foreground};
  text-decoration: none;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: ${theme.colors.gray200};
  }
`;

let RowText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

let RowTitle = styled.p`
  font-size: 14px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export let untitledConversationLabel = 'Untitled Conversation';

export let ConversationList = (p: {
  assistantId: string;
  projectId?: string | null;
  showProject?: boolean;
  emptyText: string;
  navigation: AssistantProjectNavigation;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let conversations = useConversations(organization.data?.id, instance.data?.id, {
    assistantId: p.assistantId,
    assistantProjectId: p.projectId ?? undefined,
    limit: conversationPageSize,
    order: 'desc'
  });
  let projects = useAssistantProjects(
    organization.data?.id,
    p.showProject ? instance.data?.id : null,
    { limit: projectLookupLimit, order: 'asc' }
  );
  let projectNames = new Map(
    filterVisibleProjects(projects.data?.items ?? []).map(project => [
      project.id,
      project.name
    ])
  );

  return renderWithPagination(conversations, { hidePaginationWhenUnavailable: true })(
    ({ data }) =>
      data.items.length ? (
        <Rows>
          {data.items.map(conversation => (
            <Row key={conversation.id} to={p.navigation.getConversationHref(conversation.id)}>
              <RowText>
                <RowTitle>{conversation.title?.trim() || untitledConversationLabel}</RowTitle>

                <Text size="1">Updated {conversation.updatedAt.toLocaleString()}</Text>
              </RowText>

              {p.showProject && conversation.assistantProjectId ? (
                <ToolMetaChip>
                  {projectNames.get(conversation.assistantProjectId) ?? 'Project'}
                </ToolMetaChip>
              ) : null}
            </Row>
          ))}
        </Rows>
      ) : (
        <Text size="2">{p.emptyText}</Text>
      )
  );
};
