import { useForm } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { useAiGatewayVirtualModel } from '@metorial/state';
import { Button, Input, InputLabel, Spacer, Text, theme } from '@metorial/ui';
import { RiSettings3Line } from '@remixicon/react';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../../lib/dataList';
import { formatRelativeTime } from '../../../../lib/formatDate';
import { DeleteResourceDangerZone } from '../../../deleteResourceDangerZone';
import { CopyField } from '../../common/endpointCopy';
import type { VirtualModel } from '../definition';
import type { VirtualModelDraft } from '../draft';
import { skipDraftGuardState } from '../shared';
import { CanvasPanel } from './canvasPanel';

let Facts = styled.dl`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px 16px;
  margin: 0;
  padding: 12px 0 0;
  border-top: 1px solid ${theme.colors.gray300};
  font-size: 13px;

  dt {
    color: ${theme.colors.gray700};
  }

  dd {
    margin: 0;
    text-align: right;
  }
`;

export let VirtualModelSettingsPanel = (p: {
  instanceId: string | null | undefined;
  virtualModel: VirtualModel;
  draft: VirtualModelDraft;
  canWrite: boolean;
  onClose: () => void;
}) => {
  let { organization, project, instance } = useInstanceContext();
  let loader = useAiGatewayVirtualModel(p.instanceId, p.virtualModel.id);
  let updateMutator = loader.useUpdateMutator();
  let deleteMutator = loader.useDeleteMutator();
  let navigate = useNavigate();
  let live = p.virtualModel.currentVersion;

  let form = useForm({
    initialValues: {
      name: p.virtualModel.name,
      description: p.virtualModel.description ?? ''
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

  return (
    <CanvasPanel
      label="Settings"
      icon={<RiSettings3Line />}
      title="Settings"
      onClose={p.onClose}
    >
      <form onSubmit={form.handleSubmit}>
        <Input label="Name" disabled={!p.canWrite} {...form.getFieldProps('name')} />
        <form.RenderError field="name" />

        <Spacer size={15} />

        <Input
          label="Description"
          as="textarea"
          disabled={!p.canWrite}
          {...form.getFieldProps('description')}
        />
        <form.RenderError field="description" />

        {p.canWrite && (
          <>
            <Spacer size={12} />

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

      <div>
        <InputLabel>Model Name</InputLabel>
        <CopyField value={p.virtualModel.slug} tooltip="Copy model name" fullWidth />
        <Spacer size={6} />
        <Text size="1" color="gray600">
          Apps call this virtual model by this name. It can't be changed after creation.
        </Text>
      </div>

      <Facts>
        <dt>Live Version</dt>
        <dd>{live ? `v${live.number} · ${formatRelativeTime(live.createdAt)}` : 'None'}</dd>
        <dt>Created</dt>
        <dd>{formatRelativeTime(p.virtualModel.createdAt)}</dd>
        <dt>Updated</dt>
        <dd>{formatRelativeTime(p.virtualModel.updatedAt)}</dd>
      </Facts>

      {p.canWrite && (
        <DeleteResourceDangerZone
          description="Deleting a virtual model makes requests to its model name fail with model_not_found."
          buttonLabel="Delete Virtual Model"
          confirmTitle={`Delete ${p.virtualModel.name}?`}
          confirmDescription={`Requests with model "${p.virtualModel.slug}" will start failing right away. This can't be undone.`}
          confirmText="Delete Virtual Model"
          loading={deleteMutator.isLoading}
          success={deleteMutator.isSuccess}
          onDelete={async () => {
            let [result] = await deleteMutator.mutate({});
            if (!result) return;

            p.draft.discard();
            navigate(Paths.instance.aiGateway.virtualModels(organization, project, instance), {
              state: skipDraftGuardState
            });
          }}
        />
      )}
    </CanvasPanel>
  );
};
