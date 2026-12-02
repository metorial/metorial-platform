import { useForm } from '@metorial/data-hooks';
import { DetailsSettingsLayout } from '@metorial/details-layout';
import {
  Button,
  Callout,
  Input,
  type KeyValueEntry,
  KeyValueInput,
  keyValueEntriesToRecord,
  recordToKeyValueEntries,
  Spacer
} from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React, { useState } from 'react';
import styled from 'styled-components';
import { DeleteResourceDangerZone } from '../../deleteResourceDangerZone';
import { AllowedModelsField, ExpiryField } from './forms';
import { getMetadataError, resolveTokenExpiry, type TokenExpiryPreset } from './lib';
import { type GatewayToken, useCurrentToken } from './shared';

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

let End = styled.div`
  display: flex;
  justify-content: flex-end;
`;

let GeneralSettings = ({ instanceId, token }: { instanceId: string; token: GatewayToken }) => {
  let update = useCurrentToken().token.useUpdateMutator();
  let [metadata, setMetadata] = useState<KeyValueEntry[]>(() =>
    recordToKeyValueEntries(token.metadata)
  );
  let metadataError = getMetadataError(metadata);

  let form = useForm({
    initialValues: {
      name: token.name,
      allowedModels: token.allowedModels,
      expiryPreset: (token.expiresAt ? 'custom' : 'never') as TokenExpiryPreset,
      expiryDate: token.expiresAt ? new Date(token.expiresAt) : null
    },
    onSubmit: async values => {
      let expiresAt = resolveTokenExpiry(values.expiryPreset, values.expiryDate);
      if (expiresAt === undefined || metadataError) return;

      await update.mutate({
        name: values.name.trim(),
        allowedModels: values.allowedModels,
        metadata: keyValueEntriesToRecord(metadata),
        expiresAt
      });
    },
    schema: yup =>
      yup.object({
        name: yup.string().trim().required('Name is required').max(200)
      }) as any
  });

  return (
    <Box title="General" description="Changes apply to the next request made with this token.">
      <form onSubmit={form.handleSubmit}>
        <Input label="Name" required {...form.getFieldProps('name')} />
        <form.RenderError field="name" />

        <Spacer size={16} />

        <AllowedModelsField
          instanceId={instanceId}
          value={form.values.allowedModels}
          onChange={value => form.setFieldValue('allowedModels', value)}
        />

        <Spacer size={16} />

        <ExpiryField
          preset={form.values.expiryPreset}
          date={form.values.expiryDate}
          onChange={({ preset, date }) => {
            form.setFieldValue('expiryPreset', preset);
            form.setFieldValue('expiryDate', date);
          }}
        />

        <Spacer size={16} />

        <KeyValueInput
          label="Metadata"
          description="Virtual model rules can read these values as token.metadata.*."
          keyPlaceholder="team"
          valuePlaceholder="support"
          addLabel="Add Value"
          value={metadata}
          onChange={setMetadata}
          error={metadataError ?? undefined}
        />

        <Spacer size={16} />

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

let RevokeSettings = ({ token }: { token: GatewayToken }) => {
  let revoke = useCurrentToken().token.useRevokeMutator();

  return (
    <DeleteResourceDangerZone
      description="Requests made with this token start failing right away. Its usage history stays."
      buttonLabel="Revoke Token"
      confirmTitle={`Revoke ${token.name}?`}
      confirmDescription="Requests made with this token start failing right away. Its usage history stays. This cannot be undone."
      confirmText="Revoke"
      loading={revoke.isLoading}
      success={revoke.isSuccess}
      onDelete={async () => {
        await revoke.mutate({});
      }}
    >
      <revoke.RenderError />
    </DeleteResourceDangerZone>
  );
};

export let TokenSettings = ({
  instanceId,
  token
}: {
  instanceId: string;
  token: GatewayToken;
}) => {
  let { access } = useCurrentToken();

  if (access.scopes.data && !access.canWrite) {
    return (
      <Callout color="gray">
        You need write access to the AI gateway to change this token.
      </Callout>
    );
  }

  if (token.revokedAt) {
    return <Callout color="gray">This token is revoked and can’t be changed.</Callout>;
  }

  return (
    <DetailsSettingsLayout>
      <Stack>
        <GeneralSettings instanceId={instanceId} token={token} />
        <RevokeSettings token={token} />
      </Stack>
    </DetailsSettingsLayout>
  );
};
