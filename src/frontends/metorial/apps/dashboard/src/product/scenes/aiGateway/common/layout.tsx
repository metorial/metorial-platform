import { renderWithLoader } from '@metorial/data-hooks';
import { ContentLayout } from '@metorial/layout';
import { NotFound } from '@metorial/pages';
import { Callout } from '@metorial/ui';
import React from 'react';
import { useGatewayAccess, type AiGatewayFeatures } from './access';
import { GatewayStatusBanner } from './statusBanner';

export let GatewayGate = ({ children }: { children: React.ReactNode }) => {
  let access = useGatewayAccess();

  return renderWithLoader({ flags: access.flags })(() => {
    if (!access.enabled) return <NotFound />;

    if (!access.paid) {
      return (
        <ContentLayout>
          <Callout color="gray">
            The AI gateway isn't included in this organization's plan.
          </Callout>
        </ContentLayout>
      );
    }

    return <>{children}</>;
  });
};

export let GatewayFeatureGate = ({
  feature,
  children
}: {
  feature: keyof Omit<AiGatewayFeatures, 'enabled' | 'paid'>;
  children: React.ReactNode;
}) => {
  let access = useGatewayAccess();

  return renderWithLoader({ flags: access.flags })(() =>
    access[feature] ? <>{children}</> : <NotFound />
  );
};

export let GatewayContentLayout = ({ children }: { children: React.ReactNode }) => {
  let access = useGatewayAccess();

  return (
    <ContentLayout>
      <GatewayStatusBanner config={access.config.data} />
      {children}
    </ContentLayout>
  );
};
