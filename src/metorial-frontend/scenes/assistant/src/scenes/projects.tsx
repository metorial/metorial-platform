import { renderWithLoader, renderWithPagination } from '@metorial/data-hooks';
import { PageHeader } from '@metorial/layout';
import {
  metorialAssistantSlug,
  useAssistant,
  useAssistantProject,
  useAssistantProjects,
  useCurrentInstance,
  useCurrentOrganization,
  useDashboardAgentEnabled,
  useDeleteAssistantProject
} from '@metorial/state';
import { Button, confirm, Flex, Select, Tabs, Text, theme } from '@metorial/ui';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useState } from 'react';
import styled from 'styled-components';
import {
  ConversationList,
  ProjectAreaTab,
  ProjectDetailsForm,
  ProjectFilesTab,
  ProjectSkillsTab,
  showCreateProjectModal
} from '../components';
import type { AssistantProjectNavigation } from '../lib/projectNavigation';
import {
  filterVisibleProjects,
  getProjectDeletionDescription,
  noProjectFilterId,
  pluralize
} from '../lib/projectRules';
import { AssistantStartScene } from './start';

let projectPageSize = 25;
let projectFilterLimit = 50;

let Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 1000px;
  margin: 0 auto;
  padding: 50px 20px 40px 20px;
`;

let ProjectRows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

let ProjectRow = styled(Link)`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
  background: ${theme.colors.gray200};
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  color: ${theme.colors.foreground};
  text-decoration: none;

  &:hover {
    border-color: ${theme.colors.gray600};
  }
`;

let ProjectName = styled.p`
  font-size: 15px;
  font-weight: 600;
`;

let ProjectMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;

let FilterRow = styled.div`
  max-width: 320px;
`;

let projectTabs = [
  { id: 'conversations', label: 'Conversations' },
  { id: 'files', label: 'Files' },
  { id: 'skills', label: 'Skills' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'memories', label: 'Memory' },
  { id: 'instructions', label: 'Instructions' }
];

type ProjectTabId =
  'conversations' | 'files' | 'skills' | 'workspace' | 'memories' | 'instructions';

let ProjectsList = (p: { navigation: AssistantProjectNavigation }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let projects = useAssistantProjects(organization.data?.id, instance.data?.id, {
    limit: projectPageSize,
    order: 'desc'
  });

  return renderWithPagination(projects, {
    emptyState: <Text size="2">You have no projects yet. Create one to get started.</Text>,
    hidePaginationWhenUnavailable: true
  })(({ data }) => {
    let visible = filterVisibleProjects(data.items);

    return visible.length ? (
      <ProjectRows>
        {visible.map(project => (
          <ProjectRow key={project.id} to={p.navigation.getProjectHref(project.id)}>
            <ProjectName>{project.name}</ProjectName>

            {project.description && <Text size="2">{project.description}</Text>}

            <ProjectMeta>
              <Text size="1">{pluralize(project.counts.conversations, 'conversation')}</Text>
              <Text size="1">{pluralize(project.counts.files, 'file')}</Text>
              <Text size="1">{pluralize(project.counts.skills, 'skill')}</Text>
              <Text size="1">Updated {project.updatedAt.toLocaleString()}</Text>
            </ProjectMeta>
          </ProjectRow>
        ))}
      </ProjectRows>
    ) : (
      <Text size="2">You have no projects yet. Create one to get started.</Text>
    );
  });
};

let AssistantProjectsSceneInner = (p: { navigation: AssistantProjectNavigation }) => {
  let navigate = useNavigate();

  return (
    <Page>
      <PageHeader
        title="Projects"
        description="Group related conversations and give the agent shared files, skills, memory and instructions."
        actions={
          <Button
            size="2"
            onClick={() =>
              showCreateProjectModal({
                onCreated: project => navigate(p.navigation.getProjectHref(project.id))
              })
            }
          >
            New Project
          </Button>
        }
      />

      <ProjectsList navigation={p.navigation} />
    </Page>
  );
};

export let AssistantProjectsScene = (p: {
  navigation: AssistantProjectNavigation;
  enabled?: boolean;
}) => {
  let dashboardAgentEnabled = useDashboardAgentEnabled();
  if (!(p.enabled ?? dashboardAgentEnabled)) return null;

  return <AssistantProjectsSceneInner navigation={p.navigation} />;
};

let ProjectConversations = (p: {
  projectId: string;
  navigation: AssistantProjectNavigation;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let assistant = useAssistant(
    organization.data?.id,
    instance.data?.id,
    metorialAssistantSlug
  );

  return renderWithLoader({ assistant })(({ assistant }) => (
    <ConversationList
      assistantId={assistant.data.id}
      projectId={p.projectId}
      emptyText="No conversations in this project yet. Start one above."
      navigation={p.navigation}
    />
  ));
};

let AssistantProjectSceneInner = (p: {
  projectId?: string;
  navigation: AssistantProjectNavigation;
}) => {
  let navigate = useNavigate();
  let { assistantProjectId: routeProjectId } = useParams();
  let projectId = p.projectId ?? routeProjectId;
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let project = useAssistantProject(organization.data?.id, instance.data?.id, projectId);
  let deleteProject = useDeleteAssistantProject();
  let [tab, setTab] = useState<ProjectTabId>('conversations');

  return renderWithLoader({ project })(({ project }) => (
    <Page>
      <PageHeader
        title={project.data.name}
        description={project.data.description}
        pagination={[{ label: 'Projects', href: p.navigation.projectsHref }]}
        actions={
          <Button
            size="2"
            variant="outline"
            color="red"
            loading={deleteProject.isLoading}
            onClick={() =>
              confirm({
                title: 'Delete Project',
                description: getProjectDeletionDescription(project.data),
                confirmText: 'Delete Project',
                onConfirm: async () => {
                  let [res] = await deleteProject.mutate({
                    organizationId: organization.data!.id,
                    instanceId: instance.data!.id,
                    assistantProjectId: project.data.id
                  });
                  if (res) navigate(p.navigation.projectsHref);
                }
              })
            }
          >
            Delete Project
          </Button>
        }
      />

      <deleteProject.RenderError />

      <AssistantStartScene
        enabled
        assistantSlug={metorialAssistantSlug}
        assistantProjectId={project.data.id}
        layout="embedded"
        showHeader={false}
        fullWidth
        onOpenConversation={(conversationId, state) =>
          navigate(p.navigation.getConversationHref(conversationId), { state })
        }
      />

      <Tabs
        current={tab}
        tabs={projectTabs}
        action={id => setTab(id as ProjectTabId)}
        margin={{ top: 0, bottom: 0 }}
      />

      {tab == 'conversations' && (
        <ProjectConversations projectId={project.data.id} navigation={p.navigation} />
      )}

      {tab == 'files' && <ProjectFilesTab projectId={project.data.id} />}

      {tab == 'skills' && <ProjectSkillsTab projectId={project.data.id} />}

      {tab == 'workspace' && <ProjectAreaTab projectId={project.data.id} area="workspace" />}

      {tab == 'memories' && <ProjectAreaTab projectId={project.data.id} area="memories" />}

      {tab == 'instructions' && <ProjectDetailsForm project={project.data} />}
    </Page>
  ));
};

export let AssistantProjectScene = (p: {
  projectId?: string;
  navigation: AssistantProjectNavigation;
  enabled?: boolean;
}) => {
  let dashboardAgentEnabled = useDashboardAgentEnabled();
  if (!(p.enabled ?? dashboardAgentEnabled)) return null;

  return <AssistantProjectSceneInner projectId={p.projectId} navigation={p.navigation} />;
};

let ConversationsFilter = (p: { value: string; onChange: (value: string) => void }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let projects = useAssistantProjects(organization.data?.id, instance.data?.id, {
    limit: projectFilterLimit,
    order: 'asc'
  });

  return (
    <FilterRow>
      <Select
        size="2"
        label="Project"
        value={p.value}
        onChange={p.onChange}
        items={[
          { id: noProjectFilterId, label: 'All Conversations' },
          ...filterVisibleProjects(projects.data?.items ?? []).map(project => ({
            id: project.id,
            label: project.name
          }))
        ]}
      />
    </FilterRow>
  );
};

let AssistantConversationsSceneInner = (p: { navigation: AssistantProjectNavigation }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let assistant = useAssistant(
    organization.data?.id,
    instance.data?.id,
    metorialAssistantSlug
  );
  let [projectFilter, setProjectFilter] = useState(noProjectFilterId);

  return (
    <Page>
      <PageHeader
        title="Conversations"
        description="Every conversation you have had with the agent."
        actions={
          <Flex gap={8}>
            {p.navigation.slackHref && (
              <Link to={p.navigation.slackHref}>
                <Button size="2" as="span" variant="outline">
                  Use in Slack
                </Button>
              </Link>
            )}
            <Link to={p.navigation.projectsHref}>
              <Button size="2" as="span" variant="outline">
                View Projects
              </Button>
            </Link>
          </Flex>
        }
      />

      <ConversationsFilter value={projectFilter} onChange={setProjectFilter} />

      {renderWithLoader({ assistant })(({ assistant }) => (
        <ConversationList
          key={projectFilter}
          assistantId={assistant.data.id}
          projectId={projectFilter == noProjectFilterId ? null : projectFilter}
          showProject={projectFilter == noProjectFilterId}
          emptyText="No conversations found."
          navigation={p.navigation}
        />
      ))}
    </Page>
  );
};

export let AssistantConversationsScene = (p: {
  navigation: AssistantProjectNavigation;
  enabled?: boolean;
}) => {
  let dashboardAgentEnabled = useDashboardAgentEnabled();
  if (!(p.enabled ?? dashboardAgentEnabled)) return null;

  return <AssistantConversationsSceneInner navigation={p.navigation} />;
};
