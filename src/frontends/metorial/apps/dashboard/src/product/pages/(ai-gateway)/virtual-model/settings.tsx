import { renderWithLoader, useForm } from '@metorial/data-hooks';
import { DetailsSettingsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { Button, Input, InputLabel, Spacer, Text } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { useNavigate } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { CopyField } from '../../../scenes/aiGateway/common/endpointCopy';
import { useVirtualModelDraft } from '../../../scenes/aiGateway/virtualModels/draft';
import {
  skipDraftGuardState,
  useCurrentVirtualModel
} from '../../../scenes/aiGateway/virtualModels/shared';
import { DeleteResourceDangerZone } from '../../../scenes/deleteResourceDangerZone';

export let AiGatewayVirtualModelSettingsPage = () => {
  let { organization, project, instance } = useInstanceContext();
  let { instanceId, virtualModel, canWrite } = useCurrentVirtualModel();
  let updateMutator = virtualModel.useUpdateMutator();
  let deleteMutator = virtualModel.useDeleteMutator();
  let draft = useVirtualModelDraft(instanceId, virtualModel.data);
  let navigate = useNavigate();

  let form = useForm({
    initialValues: {
      name: virtualModel.data?.name ?? '',
      description: virtualModel.data?.description ?? ''
    },
    updateInitialValues: true,
    onSubmit: async values => {
      await updateMutator.mutate({
        name: values.name.trim(),
        description: values.description.trim() || null
      });
    },
    schema: yup =>
      yup.object({
        name: yup.string().trim().required('Name is required').max(100),
        description: yup.string().max(500)
      })
  });

  return renderWithLoader({ virtualModel })(({ virtualModel }) => (
    <DetailsSettingsLayout>
      <Box title="General" description="How this virtual model is labelled in the dashboard.">
        <form onSubmit={form.handleSubmit}>
          <Input label="Name" disabled={!canWrite} {...form.getFieldProps('name')} />
          <form.RenderError field="name" />

          <Spacer size={15} />

          <InputLabel>Model Name</InputLabel>
          <CopyField value={virtualModel.data.slug} tooltip="Copy model name" />
          <Spacer size={6} />
          <Text size="1" color="gray600">
            Apps call this virtual model by this name. It can't be changed after creation.
          </Text>

          <Spacer size={15} />

          <Input
            label="Description"
            as="textarea"
            disabled={!canWrite}
            {...form.getFieldProps('description')}
          />
          <form.RenderError field="description" />

          {canWrite && (
            <>
              <Spacer size={15} />

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  size="2"
                  type="submit"
                  loading={updateMutator.isLoading}
                  success={updateMutator.isSuccess}
                >
                  Save
                </Button>
              </div>
            </>
          )}

          <updateMutator.RenderError />
        </form>
      </Box>

      {canWrite && (
        <>
          <Spacer size={20} />

          <DeleteResourceDangerZone
            description="Deleting a virtual model makes requests to its model name fail with model_not_found."
            buttonLabel="Delete Virtual Model"
            confirmTitle={`Delete ${virtualModel.data.name}?`}
            confirmDescription={`Requests with model "${virtualModel.data.slug}" will start failing right away. This can't be undone.`}
            confirmText="Delete Virtual Model"
            loading={deleteMutator.isLoading}
            success={deleteMutator.isSuccess}
            onDelete={async () => {
              let [res] = await deleteMutator.mutate({});
              if (!res) return;

              draft.discard();
              navigate(
                Paths.instance.aiGateway.virtualModels(organization, project, instance),
                {
                  state: skipDraftGuardState
                }
              );
            }}
          />
        </>
      )}
    </DetailsSettingsLayout>
  ));
};
