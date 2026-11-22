import { useForm } from '@metorial/data-hooks';
import {
  useAssistantProject,
  useCreateAssistantProject,
  useCurrentInstance,
  useCurrentOrganization,
  type AssistantProject
} from '@metorial/state';
import { Button, Dialog, Input, showModal } from '@metorial/ui';
import styled from 'styled-components';
import {
  buildCreateProjectBody,
  buildUpdateProjectBody,
  isProjectFormChanged,
  projectLimits,
  toProjectFormValues,
  type ProjectFormValues
} from '../lib/projectRules';

let Fields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

let useProjectForm = (p: {
  project?: Pick<AssistantProject, 'name' | 'description' | 'instructions'> | null;
  onSubmit: (values: ProjectFormValues) => Promise<void>;
}) =>
  useForm({
    initialValues: toProjectFormValues(p.project),
    updateInitialValues: true,
    onSubmit: p.onSubmit,
    schema: yup =>
      yup.object({
        name: yup
          .string()
          .trim()
          .required('Name is required')
          .max(
            projectLimits.nameMaxLength,
            `Name can be at most ${projectLimits.nameMaxLength} characters`
          ),
        description: yup
          .string()
          .max(
            projectLimits.descriptionMaxLength,
            `Description can be at most ${projectLimits.descriptionMaxLength} characters`
          ),
        instructions: yup
          .string()
          .max(
            projectLimits.instructionsMaxLength,
            `Instructions can be at most ${projectLimits.instructionsMaxLength} characters`
          )
      })
  });

let ProjectFormFields = (p: { form: ReturnType<typeof useProjectForm> }) => (
  <Fields>
    <div>
      <Input label="Name" required autoFocus {...p.form.getFieldProps('name')} />
      <p.form.RenderError field="name" />
    </div>

    <div>
      <Input
        label="Description"
        description="A short summary shown in the project list."
        {...p.form.getFieldProps('description')}
      />
      <p.form.RenderError field="description" />
    </div>

    <div>
      <Input
        label="Instructions"
        description="Optional. Guidance the agent follows in every conversation in this project."
        as="textarea"
        minRows={4}
        maxRows={14}
        {...p.form.getFieldProps('instructions')}
      />
      <p.form.RenderError field="instructions" />
    </div>
  </Fields>
);

let CreateProjectForm = (p: {
  onCreated: (project: AssistantProject) => void;
  close: () => void;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let createProject = useCreateAssistantProject();

  let form = useProjectForm({
    onSubmit: async values => {
      if (!organization.data || !instance.data) return;

      let [project] = await createProject.mutate({
        organizationId: organization.data.id,
        instanceId: instance.data.id,
        ...buildCreateProjectBody(values)
      });
      if (!project) return;

      p.close();
      p.onCreated(project);
    }
  });

  return (
    <form onSubmit={form.handleSubmit}>
      <ProjectFormFields form={form} />

      <createProject.RenderError />

      <Dialog.Actions>
        <Button
          type="button"
          variant="outline"
          disabled={createProject.isLoading}
          onClick={p.close}
        >
          Cancel
        </Button>

        <Button
          type="submit"
          loading={createProject.isLoading}
          success={createProject.isSuccess}
          disabled={!form.isValid || !form.dirty}
        >
          Create Project
        </Button>
      </Dialog.Actions>
    </form>
  );
};

export let showCreateProjectModal = (p: { onCreated: (project: AssistantProject) => void }) =>
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={650}>
      <Dialog.Title>New Project</Dialog.Title>

      <Dialog.Description>
        Group related conversations and give the agent shared files, skills, memory and
        instructions.
      </Dialog.Description>

      <CreateProjectForm onCreated={p.onCreated} close={close} />
    </Dialog.Wrapper>
  ));

export let ProjectDetailsForm = (p: { project: AssistantProject }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let project = useAssistantProject(organization.data?.id, instance.data?.id, p.project.id);
  let updateProject = project.useUpdateMutator();

  let form = useProjectForm({
    project: p.project,
    onSubmit: async values => {
      await updateProject.mutate(buildUpdateProjectBody(values));
    }
  });

  return (
    <form onSubmit={form.handleSubmit}>
      <ProjectFormFields form={form} />

      <updateProject.RenderError />

      <Button
        type="submit"
        size="2"
        style={{ marginTop: 16 }}
        loading={updateProject.isLoading}
        success={updateProject.isSuccess}
        disabled={!form.isValid || !isProjectFormChanged(form.values, p.project)}
      >
        Save Changes
      </Button>
    </form>
  );
};
