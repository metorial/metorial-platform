import { useForm } from '@metorial/data-hooks';
import { DetailsSettingsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { Button, Input, NumberInput, Spacer, Switch } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { DeleteResourceDangerZone } from '../../deleteResourceDangerZone';
import { CredentialInputs, CredentialsLockNote, useCredentialsForm } from './credentialFields';
import { toConnectionCredentials } from './providerFields';
import { useCurrentConnection, type ConnectionDetail } from './shared';

let minPriority = -1000;

let maxPriority = 1000;

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

let End = styled.div`
  display: flex;
  justify-content: flex-end;
`;

let GeneralSettings = ({ connection }: { connection: ConnectionDetail }) => {
  let update = useCurrentConnection().connection.useUpdateMutator();

  let form = useForm({
    initialValues: {
      name: connection.name,
      description: connection.description ?? '',
      priority: connection.priority,
      zdr: connection.features.zdr
    },
    updateInitialValues: true,
    onSubmit: async values => {
      await update.mutate({
        name: values.name.trim(),
        description: values.description.trim() || null,
        priority: values.priority,
        features: { zdr: values.zdr }
      });
    },
    schema: yup =>
      yup.object({
        name: yup
          .string()
          .trim()
          .required('Name is required')
          .max(200, 'Use at most 200 characters'),
        description: yup.string().max(2000, 'Use at most 2000 characters'),
        priority: yup
          .number()
          .integer('Use a whole number')
          .min(minPriority, `Use a value from ${minPriority} to ${maxPriority}`)
          .max(maxPriority, `Use a value from ${minPriority} to ${maxPriority}`)
          .required('Priority is required'),
        zdr: yup.boolean()
      })
  });

  return (
    <Box
      title="General"
      description="How this connection is named and when the gateway picks it."
    >
      <form onSubmit={form.handleSubmit}>
        <Input label="Name" {...form.getFieldProps('name')} />
        <form.RenderError field="name" />

        <Spacer size={15} />

        <Input
          label="Description"
          as="textarea"
          minRows={2}
          {...form.getFieldProps('description')}
        />
        <form.RenderError field="description" />

        <Spacer size={15} />

        <NumberInput
          label="Priority"
          description="Higher is tried first. Connections with the same priority share traffic."
          min={minPriority}
          max={maxPriority}
          step={1}
          value={form.values.priority}
          onChange={value => form.setFieldValue('priority', value ?? 0)}
          onBlur={() => form.setFieldTouched('priority', true)}
        />
        <form.RenderError field="priority" />

        <Spacer size={15} />

        <Switch
          label="Zero Data Retention"
          description="This account has zero data retention with the provider. Requests that require it can use this connection."
          checked={form.values.zdr}
          onCheckedChange={value => form.setFieldValue('zdr', value)}
        />

        <Spacer size={15} />

        <End>
          <Button size="2" type="submit" loading={update.isLoading} success={update.isSuccess}>
            Save
          </Button>
        </End>
        <update.RenderError />
      </form>
    </Box>
  );
};

let CredentialSettings = ({ connection }: { connection: ConnectionDetail }) => {
  let update = useCurrentConnection().connection.useUpdateMutator();

  let credentials = useCredentialsForm({
    providerSlug: connection.provider.slug,
    config: connection.config,
    secretsOptional: Object.keys(connection.config ?? {}).length > 0,
    onSubmit: async values => {
      let input = toConnectionCredentials(credentials.fields, values, {
        config: connection.config
      });
      if (!input.credentials && !input.config) return;

      let [res] = await update.mutate(input);
      if (res) credentials.form.resetForm();
    }
  });

  return (
    <Box
      title="Credentials"
      description={`Currently ${connection.credentialHint ?? 'set'}. Replacing them checks the new credentials before they’re used.`}
    >
      <form onSubmit={credentials.form.handleSubmit}>
        <CredentialInputs {...credentials} secretPlaceholder="Paste a new key" />

        <Spacer size={15} />

        <CredentialsLockNote>
          Encrypted and never shown again. We check them right away.
        </CredentialsLockNote>

        <Spacer size={15} />

        <End>
          <Button size="2" type="submit" loading={update.isLoading} success={update.isSuccess}>
            Replace & Check
          </Button>
        </End>
        <update.RenderError />
      </form>
    </Box>
  );
};

let DangerZone = ({ connection }: { connection: ConnectionDetail }) => {
  let { organization, project, instance } = useInstanceContext();
  let navigate = useNavigate();

  let loader = useCurrentConnection().connection;
  let deleteConnection = loader.useDeleteMutator();
  let enable = loader.useEnableMutator();
  let disable = loader.useDisableMutator();

  let isDisabled = connection.status == 'disabled';
  let toggle = isDisabled ? enable : disable;

  return (
    <DeleteResourceDangerZone
      description="Removes the credentials. Past requests keep their logs."
      buttonLabel="Delete Connection"
      confirmTitle={`Delete ${connection.name}?`}
      confirmDescription="The gateway stops routing to this connection and its credentials are removed. Past requests keep their logs."
      loading={deleteConnection.isLoading}
      success={deleteConnection.isSuccess}
      onDelete={async () => {
        let [res] = await deleteConnection.mutate({});
        if (!res) return;

        navigate(Paths.instance.aiGateway.connections(organization, project, instance));
      }}
    >
      <Switch
        label="Enabled"
        description="Disabled connections keep their credentials but receive no traffic."
        checked={toggle.isLoading ? isDisabled : !isDisabled}
        disabled={toggle.isLoading}
        onCheckedChange={() => toggle.mutate({})}
      />
      <toggle.RenderError />
      <deleteConnection.RenderError />
    </DeleteResourceDangerZone>
  );
};

export let ConnectionSettings = ({ connection }: { connection: ConnectionDetail }) => (
  <DetailsSettingsLayout>
    <Stack>
      <GeneralSettings connection={connection} />
      <CredentialSettings connection={connection} />
      <DangerZone connection={connection} />
    </Stack>
  </DetailsSettingsLayout>
);
