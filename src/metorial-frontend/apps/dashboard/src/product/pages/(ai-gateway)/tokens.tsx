import { renderWithLoader } from '@metorial/data-hooks';
import { PageHeader } from '@metorial/layout';
import { aiGatewayTokensLoader } from '@metorial/state';
import { Button } from '@metorial/ui';
import { RiAddLine, RiKey2Line } from '@remixicon/react';
import React, { useEffect, useRef } from 'react';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayEmptyState } from '../../scenes/aiGateway/common/emptyState';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { showCreateTokenDialog } from '../../scenes/aiGateway/tokens/forms';
import { parseTokenStatusFilter } from '../../scenes/aiGateway/tokens/lib';
import { TokenPanel } from '../../scenes/aiGateway/tokens/panel';
import { useTokenPanelParams } from '../../scenes/aiGateway/tokens/shared';
import { TokensTable } from '../../scenes/aiGateway/tokens/table';

export let AiGatewayTokensPage = () => {
  let access = useGatewayAccess();
  let instanceId = access.instanceId;
  let panel = useTokenPanelParams();
  let status = parseTokenStatusFilter(panel.status);

  let anyToken = aiGatewayTokensLoader.use(instanceId ? { instanceId, limit: 1 } : null);
  let scopesLoaded = !!access.scopes.data;
  let createHandled = useRef(false);

  let openCreate = () => {
    if (!instanceId) return;

    showCreateTokenDialog({
      instanceId,
      onCreated: token => panel.openToken(token.id)
    });
  };

  useEffect(() => {
    if (!panel.createRequested) {
      createHandled.current = false;
      return;
    }
    if (!instanceId || !scopesLoaded || createHandled.current) return;

    createHandled.current = true;
    panel.clearCreate();
    if (access.canWrite) openCreate();
  }, [panel.createRequested, instanceId, scopesLoaded, access.canWrite]);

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
          <TokensTable
            status={status}
            onStatusChange={panel.setStatus}
            selectedTokenId={panel.tokenId}
            onOpen={panel.openToken}
          />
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

      {instanceId && (
        <TokenPanel
          instanceId={instanceId}
          tokenId={panel.tokenId}
          onClose={() => panel.openToken(null)}
        />
      )}
    </GatewayContentLayout>
  );
};
