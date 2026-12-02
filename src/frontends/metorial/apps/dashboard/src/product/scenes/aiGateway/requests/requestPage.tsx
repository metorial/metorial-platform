import { renderWithLoader } from '@metorial/data-hooks';
import React from 'react';
import { useGatewayAccess } from '../common/access';
import { GatewayContentLayout } from '../common/layout';
import { RequestDetail } from './requestPanel';
import { RequestsNoAccess } from './requests';

export let AiGatewayRequestDetail = ({ inferenceLogId }: { inferenceLogId: string }) => {
  let access = useGatewayAccess();

  return renderWithLoader({ scopes: access.scopes })(() =>
    access.canReadLogs ? (
      <GatewayContentLayout>
        <RequestDetail inferenceLogId={inferenceLogId} />
      </GatewayContentLayout>
    ) : (
      <RequestsNoAccess title="Request" />
    )
  );
};
