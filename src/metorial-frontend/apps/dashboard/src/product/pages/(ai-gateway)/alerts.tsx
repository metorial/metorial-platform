import { Paths } from '@metorial/frontend-config';
import { PageHeader } from '@metorial/layout';
import { Button } from '@metorial/ui';
import { RiAddLine, RiNotification3Line } from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import { useInstanceContext } from '../../lib/dataList';
import { showSpendAlertDialog } from '../../scenes/aiGateway/alerts/form';
import { SpendAlertsTable } from '../../scenes/aiGateway/alerts/table';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayEmptyState } from '../../scenes/aiGateway/common/emptyState';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';

export let AiGatewayAlertsPage = () => {
  let access = useGatewayAccess();
  let ctx = useInstanceContext();
  let instanceId = access.instanceId;

  let addAlert = () => instanceId && showSpendAlertDialog({ instanceId });

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Spend Alerts"
        description="Email organization members before a spend limit is reached, not after."
        actions={
          access.canWrite && (
            <Button size="2" iconLeft={<RiAddLine />} onClick={addAlert}>
              Add Alert
            </Button>
          )
        }
      />

      <SpendAlertsTable
        canWrite={access.canWrite}
        emptyState={() => (
          <GatewayEmptyState
            icon={<RiNotification3Line />}
            eyebrow="Spend Alerts"
            title="Get notified before a limit is hit"
            description="An alert notifies members when spend reaches a share of a spend limit on the instance, a token or a consumer. The first instance spend limit gets a default alert at 50, 75 and 100% for all admins."
            actions={
              access.canWrite && (
                <>
                  <Link
                    to={Paths.instance.aiGateway.limits(
                      ctx.organization,
                      ctx.project,
                      ctx.instance
                    )}
                  >
                    <Button as="span" size="2" variant="outline">
                      Set a Spend Limit
                    </Button>
                  </Link>
                  <Button size="2" iconLeft={<RiAddLine />} onClick={addAlert}>
                    Add Alert
                  </Button>
                </>
              )
            }
          />
        )}
      />
    </GatewayContentLayout>
  );
};
