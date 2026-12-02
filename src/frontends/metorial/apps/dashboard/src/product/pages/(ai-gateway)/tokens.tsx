import { renderWithLoader } from '@metorial/data-hooks';
import { PageHeader } from '@metorial/layout';
import { aiGatewayTokensLoader } from '@metorial/state';
import { Button } from '@metorial/ui';
import { RiAddLine, RiKey2Line } from '@remixicon/react';
import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayEmptyState } from '../../scenes/aiGateway/common/emptyState';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { useGatewayLinks } from '../../scenes/aiGateway/common/links';
import { showCreateTokenDialog } from '../../scenes/aiGateway/tokens/forms';
import { useCreateTokenParam } from '../../scenes/aiGateway/tokens/shared';
import { TokensTable } from '../../scenes/aiGateway/tokens/table';

export let AiGatewayTokensPage = () => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let navigate = useNavigate();
  let instanceId = access.instanceId;
  let create = useCreateTokenParam();

  let anyToken = aiGatewayTokensLoader.use(instanceId ? { instanceId, limit: 1 } : null);
  let scopesLoaded = !!access.scopes.data;
  let createHandled = useRef(false);

  let openCreate = () => {
    if (!instanceId) return;

    showCreateTokenDialog({
      instanceId,
      onCreated: token => navigate(links.tokenHref(token.id))
    });
  };

  useEffect(() => {
    if (!create.createRequested) {
      createHandled.current = false;
      return;
    }
    if (!instanceId || !scopesLoaded || createHandled.current) return;

    createHandled.current = true;
    create.clearCreate();
    if (access.canWrite) openCreate();
  }, [create.createRequested, instanceId, scopesLoaded, access.canWrite]);

  let createButton = access.canWrite ? (
    <Button size="2" iconLeft={<RiAddLine />} onClick={openCreate}>
      Create Token
    </Button>
  ) : undefined;

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Gateway Tokens"
        description="Tokens authenticate requests to the gateway. Give each app or customer its own token to restrict models, cap spend and attribute usage."
        actions={createButton}
      />

      {renderWithLoader({ anyToken })(({ anyToken }) =>
        anyToken.data.items.length ? (
          <TokensTable onOpen={tokenId => navigate(links.tokenHref(tokenId))} />
        ) : (
          <GatewayEmptyState
            icon={<RiKey2Line />}
            eyebrow="Gateway Tokens"
            title="Create your first token"
            description="Use it as the API key in any OpenAI- or Anthropic-compatible SDK."
            actions={createButton}
          />
        )
      )}
    </GatewayContentLayout>
  );
};
