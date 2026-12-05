import type { DashboardInstanceAiGatewayProviderConnectionsCreateOutput } from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayProviders, useCreateAiGatewayProviderConnection } from '@metorial/state';
import { Button, Dialog, showModal, Spacer, Text, theme } from '@metorial/ui';
import { RiArrowLeftLine } from '@remixicon/react';
import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { useGatewayLinks } from '../common/links';
import { ProviderLogo } from '../common/logos';
import {
  isConnectableProvider,
  providerKindLabels,
  type GatewayProvider
} from '../catalog/model';
import { CredentialInputs, CredentialsLockNote, useCredentialsForm } from './credentialFields';
import { toConnectionCredentials } from './providerFields';

export type CreatedConnection = DashboardInstanceAiGatewayProviderConnectionsCreateOutput;

let ProviderGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 8px;
  max-height: 420px;
  overflow-y: auto;
`;

let ProviderOption = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
  background: ${theme.colors.background};
  text-align: left;
  cursor: pointer;
  min-width: 0;

  &:hover,
  &:focus-visible {
    border-color: ${theme.colors.gray500};
    background: ${theme.colors.gray100};
    outline: none;
  }
`;

let OptionText = styled.span`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

let SelectedProvider = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
`;

let ProviderPicker = ({
  instanceId,
  onSelect
}: {
  instanceId: string;
  onSelect: (provider: GatewayProvider) => void;
}) => {
  let providers = useAiGatewayProviders(instanceId);

  return renderWithLoader({ providers })(({ providers }) => {
    let connectable = providers.data.items
      .filter(isConnectableProvider)
      .sort((a, b) => a.name.localeCompare(b.name));

    if (!connectable.length) {
      return (
        <Text size="2" color="gray600">
          No providers can be connected right now.
        </Text>
      );
    }

    return (
      <ProviderGrid>
        {connectable.map(provider => (
          <ProviderOption key={provider.id} type="button" onClick={() => onSelect(provider)}>
            <ProviderLogo provider={provider} size={28} />
            <OptionText>
              <Text size="2" weight="strong" truncate>
                {provider.name}
              </Text>
              <Text size="1" color="gray600">
                {providerKindLabels[provider.kind]}
              </Text>
            </OptionText>
          </ProviderOption>
        ))}
      </ProviderGrid>
    );
  });
};

let CredentialsStep = ({
  instanceId,
  provider,
  onBack,
  onCreated
}: {
  instanceId: string;
  provider: Pick<GatewayProvider, 'slug' | 'name' | 'logoUrl'>;
  onBack?: () => void;
  onCreated: (connection: CreatedConnection) => void;
}) => {
  let create = useCreateAiGatewayProviderConnection();

  let credentials = useCredentialsForm({
    providerSlug: provider.slug,
    onSubmit: async values => {
      let input = toConnectionCredentials(credentials.fields, values);
      let [res] = await create.mutate({
        instanceId,
        provider: provider.slug,
        credentials: input.credentials ?? {},
        config: input.config
      });

      if (res) onCreated(res);
    }
  });

  return (
    <form onSubmit={credentials.form.handleSubmit}>
      <SelectedProvider>
        <ProviderLogo provider={provider} size={28} />
        <Text size="3" weight="strong">
          {provider.name}
        </Text>
      </SelectedProvider>

      <CredentialInputs {...credentials} />

      <Spacer size={16} />

      <CredentialsLockNote />

      <create.RenderError />

      <Spacer size={16} />

      <Dialog.Actions>
        {onBack && (
          <Button
            type="button"
            size="2"
            variant="outline"
            iconLeft={<RiArrowLeftLine />}
            onClick={onBack}
          >
            Back
          </Button>
        )}
        <Button type="submit" size="2" loading={create.isLoading} success={create.isSuccess}>
          Connect & Check
        </Button>
      </Dialog.Actions>
    </form>
  );
};

let CreateConnectionDialog = ({
  instanceId,
  provider: initialProvider,
  onCreated
}: {
  instanceId: string;
  provider?: Pick<GatewayProvider, 'slug' | 'name' | 'logoUrl'>;
  onCreated: (connection: CreatedConnection) => void;
}) => {
  let [provider, setProvider] = useState(initialProvider ?? null);

  return (
    <>
      <Dialog.Title>{provider ? `Connect ${provider.name}` : 'Add Connection'}</Dialog.Title>
      <Dialog.Description>
        {provider
          ? 'Requests through this connection are billed by the provider and use your rate limits.'
          : 'Choose the provider you have an account with.'}
      </Dialog.Description>

      {provider ? (
        <CredentialsStep
          instanceId={instanceId}
          provider={provider}
          onBack={initialProvider ? undefined : () => setProvider(null)}
          onCreated={onCreated}
        />
      ) : (
        <ProviderPicker instanceId={instanceId} onSelect={setProvider} />
      )}
    </>
  );
};

export let showCreateConnectionDialog = (opts: {
  instanceId: string;
  provider?: Pick<GatewayProvider, 'slug' | 'name' | 'logoUrl'>;
  onCreated?: (connection: CreatedConnection) => void;
}) =>
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} variant="padded" width={560}>
      <CreateConnectionDialog
        instanceId={opts.instanceId}
        provider={opts.provider}
        onCreated={connection => {
          close();
          opts.onCreated?.(connection);
        }}
      />
    </Dialog.Wrapper>
  ));

export let useAddConnection = () => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let navigate = useNavigate();

  return useCallback(
    (provider?: Pick<GatewayProvider, 'slug' | 'name' | 'logoUrl'>) => {
      if (!access.instanceId) return;

      showCreateConnectionDialog({
        instanceId: access.instanceId,
        provider,
        onCreated: connection => navigate(links.connectionHref(connection.id))
      });
    },
    [access.instanceId, links, navigate]
  );
};
