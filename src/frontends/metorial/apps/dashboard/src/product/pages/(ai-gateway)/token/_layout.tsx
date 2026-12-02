import { InitialLoadBoundary, renderWithLoader } from '@metorial/data-hooks';
import { DetailsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { Callout, RenderDate, Text } from '@metorial/ui';
import { RiKey2Line } from '@remixicon/react';
import React from 'react';
import { Outlet } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayLinks } from '../../../scenes/aiGateway/common/links';
import { getTokenStatus } from '../../../scenes/aiGateway/common/statusBadge';
import { GatewayStatusBanner } from '../../../scenes/aiGateway/common/statusBanner';
import {
  AllowedModels,
  type GatewayToken,
  TokenConsumer,
  TokenSecretPreview,
  useCurrentToken,
  useVirtualModelSlugs
} from '../../../scenes/aiGateway/tokens/shared';

let InactiveNotice = ({ token }: { token: GatewayToken }) => {
  let status = getTokenStatus(token);

  if (status == 'revoked' && token.revokedAt) {
    return (
      <Callout color="red">
        <strong>Revoked.</strong> Revoked on <RenderDate date={token.revokedAt} format="date" />.
        Requests made with this token are rejected.
      </Callout>
    );
  }

  if (status == 'expired' && token.expiresAt) {
    return (
      <Callout color="orange">
        <strong>Expired.</strong> Expired on <RenderDate date={token.expiresAt} format="date" />.
        Requests made with this token are rejected. Change the expiry in the settings to use it
        again.
      </Callout>
    );
  }

  return null;
};

export let AiGatewayTokenLayout = () => {
  let { organization, project, instance } = useInstanceContext();
  let links = useGatewayLinks();
  let { access, tokenId, token } = useCurrentToken();
  let virtualModelSlugs = useVirtualModelSlugs(access.instanceId);

  let data = token.data;

  return (
    <DetailsLayout
      entity={data ? { id: data.id, name: data.name } : null}
      icon={<RiKey2Line />}
      breadcrumbs={[
        {
          label: 'Gateway Tokens',
          to: Paths.instance.aiGateway.tokens(organization, project, instance)
        },
        { label: data?.name, to: links.tokenHref(tokenId) }
      ]}
      tabs={[
        { label: 'Overview', to: links.tokenHref(tokenId) },
        { label: 'Limits', to: links.tokenHref(tokenId, 'limits') },
        ...(access.guardrails
          ? [{ label: 'Guardrails', to: links.tokenHref(tokenId, 'guardrails') }]
          : []),
        { label: 'Settings', to: links.tokenHref(tokenId, 'settings') }
      ]}
      attributes={
        data
          ? [
              { label: 'Secret', value: <TokenSecretPreview token={data} /> },
              ...(data.consumer
                ? [{ label: 'Consumer', value: <TokenConsumer consumer={data.consumer} /> }]
                : []),
              {
                label: 'Models',
                value: (
                  <AllowedModels
                    models={data.allowedModels}
                    virtualModelSlugs={virtualModelSlugs}
                    stacked
                  />
                )
              },
              {
                label: 'Expires',
                value: data.expiresAt ? (
                  <RenderDate date={data.expiresAt} format="date" plain />
                ) : (
                  <Text size="2">Never</Text>
                )
              },
              {
                label: 'Last Used',
                value: data.lastUsedAt ? (
                  <RenderDate date={data.lastUsedAt} plain />
                ) : (
                  <Text size="2">Never</Text>
                )
              },
              { label: 'Created', value: <RenderDate date={data.createdAt} format="date" plain /> }
            ]
          : []
      }
    >
      <GatewayStatusBanner config={access.config.data} />

      <InitialLoadBoundary>
        {renderWithLoader({ token })(({ token }) => (
          <>
            <InactiveNotice token={token.data} />
            <Outlet />
          </>
        ))}
      </InitialLoadBoundary>
    </DetailsLayout>
  );
};
