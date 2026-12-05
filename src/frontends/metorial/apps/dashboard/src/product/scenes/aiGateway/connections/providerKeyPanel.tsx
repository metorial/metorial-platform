import { renderWithLoader } from '@metorial/data-hooks';
import {
  useAiGatewayProviderConnection,
  useCreateAiGatewayProviderConnection
} from '@metorial/state';
import { Button, Panel, showModal, Spacer, Text, theme } from '@metorial/ui';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { GatewayProvider } from '../catalog/model';
import { useGatewayAccess } from '../common/access';
import { useGatewayLinks } from '../common/links';
import { ProviderLogo } from '../common/logos';
import { sortConnectionsByPriority, type GatewayConnection } from '../models/offeringStatus';
import { CredentialInputs, CredentialsLockNote, useCredentialsForm } from './credentialFields';
import { useAllProviderConnections } from './data';
import { ConnectionEnabledSwitch } from './enabledSwitch';
import { toConnectionCredentials } from './providerFields';
import { ConnectionStatusBadge } from './shared';

type PanelProvider = Pick<GatewayProvider, 'slug' | 'name' | 'logoUrl'>;

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

let Section = styled.div`
  display: flex;
  flex-direction: column;

  &:not(:last-child) {
    border-bottom: 1px solid ${theme.colors.gray300};
    padding-bottom: 20px;
  }
`;

let SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
`;

let HeaderText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

let HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

let Actions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
`;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray700};
`;

let ProviderTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

let ExistingConnection = ({
  instanceId,
  connection,
  canWrite
}: {
  instanceId: string;
  connection: GatewayConnection;
  canWrite: boolean;
}) => {
  let links = useGatewayLinks();
  let loader = useAiGatewayProviderConnection(instanceId, connection.id);
  let update = loader.useUpdateMutator();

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
    <Section>
      <SectionHeader>
        <HeaderText>
          <Text size="2" weight="strong">
            {connection.name}
          </Text>
          <Mono>{connection.credentialHint ?? '—'}</Mono>
        </HeaderText>

        <HeaderActions>
          <ConnectionStatusBadge connection={connection} />
          <ConnectionEnabledSwitch
            instanceId={instanceId}
            connection={connection}
            disabled={!canWrite}
          />
        </HeaderActions>
      </SectionHeader>

      {canWrite && (
        <form onSubmit={credentials.form.handleSubmit}>
          <CredentialInputs {...credentials} secretPlaceholder="Paste a new key" />

          <Spacer size={12} />

          <CredentialsLockNote>
            Encrypted and never shown again. We check it right away.
          </CredentialsLockNote>

          <Spacer size={12} />

          <Actions>
            <Link to={links.connectionHref(connection.id)}>
              <Button as="span" size="2" variant="outline">
                Details
              </Button>
            </Link>
            <Button
              size="2"
              type="submit"
              loading={update.isLoading}
              success={update.isSuccess}
            >
              Replace & Check
            </Button>
          </Actions>
          <update.RenderError />
        </form>
      )}
    </Section>
  );
};

let NewKeyForm = ({
  instanceId,
  provider,
  onCancel,
  onCreated
}: {
  instanceId: string;
  provider: PanelProvider;
  onCancel?: () => void;
  onCreated?: () => void;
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

      if (res) onCreated?.();
    }
  });

  return (
    <Section>
      <form onSubmit={credentials.form.handleSubmit}>
        <CredentialInputs {...credentials} />

        <Spacer size={12} />

        <CredentialsLockNote />

        <Spacer size={12} />

        <Actions>
          {onCancel && (
            <Button
              type="button"
              size="2"
              variant="outline"
              disabled={create.isLoading}
              onClick={onCancel}
            >
              Cancel
            </Button>
          )}
          <Button type="submit" size="2" loading={create.isLoading} success={create.isSuccess}>
            Connect & Check
          </Button>
        </Actions>
        <create.RenderError />
      </form>
    </Section>
  );
};

let PanelBody = ({
  instanceId,
  provider
}: {
  instanceId: string;
  provider: PanelProvider;
}) => {
  let access = useGatewayAccess();
  let connections = useAllProviderConnections(instanceId);
  let [adding, setAdding] = useState(false);

  return renderWithLoader({ connections })(({ connections }) => {
    let existing = sortConnectionsByPriority(
      connections.data.items.filter(connection => connection.provider.slug == provider.slug)
    );

    return (
      <Stack>
        {existing.map(connection => (
          <ExistingConnection
            key={connection.id}
            instanceId={instanceId}
            connection={connection}
            canWrite={access.canWrite}
          />
        ))}

        {access.canWrite &&
          (!existing.length || adding ? (
            <NewKeyForm
              instanceId={instanceId}
              provider={provider}
              onCancel={existing.length ? () => setAdding(false) : undefined}
              onCreated={() => setAdding(false)}
            />
          ) : (
            <div>
              <Button size="2" variant="outline" onClick={() => setAdding(true)}>
                Add Another Key
              </Button>
            </div>
          ))}
      </Stack>
    );
  });
};

export let showProviderKeyPanel = (opts: { instanceId: string; provider: PanelProvider }) =>
  showModal(({ dialogProps }) => (
    <Panel.Wrapper {...dialogProps} width={560}>
      <Panel.Header>
        <Panel.Title>
          <ProviderTitle>
            <ProviderLogo provider={opts.provider} size={28} />
            {opts.provider.name}
          </ProviderTitle>
        </Panel.Title>
      </Panel.Header>

      <Panel.Content>
        <PanelBody instanceId={opts.instanceId} provider={opts.provider} />
      </Panel.Content>
    </Panel.Wrapper>
  ));
