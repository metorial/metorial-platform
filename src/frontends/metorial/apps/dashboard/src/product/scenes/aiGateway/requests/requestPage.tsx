import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { PageHeader } from '@metorial/layout';
import React from 'react';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { GatewayContentLayout } from '../common/layout';
import { requestHref } from '../common/links';
import { CopyRequestLink, RequestDetail } from './requestPanel';
import { RequestsNoAccess } from './requests';

let RequestPageContent = ({ inferenceLogId }: { inferenceLogId: string }) => {
  let ctx = useInstanceContext();
  let requestsHref = Paths.instance.aiGateway.requests(
    ctx.organization,
    ctx.project,
    ctx.instance
  );

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Request"
        pagination={[
          { label: 'Requests', href: requestsHref },
          { label: inferenceLogId, href: requestHref(ctx, inferenceLogId) }
        ]}
        actions={<CopyRequestLink inferenceLogId={inferenceLogId} />}
      />
      <RequestDetail inferenceLogId={inferenceLogId} />
    </GatewayContentLayout>
  );
};

export let AiGatewayRequestDetail = ({ inferenceLogId }: { inferenceLogId: string }) => {
  let access = useGatewayAccess();

  return renderWithLoader({ scopes: access.scopes })(() =>
    access.canReadLogs ? (
      <RequestPageContent inferenceLogId={inferenceLogId} />
    ) : (
      <RequestsNoAccess title="Request" />
    )
  );
};
