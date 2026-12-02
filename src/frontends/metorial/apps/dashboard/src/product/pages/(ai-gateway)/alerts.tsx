import { Paths } from '@metorial/frontend-config';
import { PageHeader } from '@metorial/layout';
import { aiGatewayLimitAlertsLoader } from '@metorial/state';
import { Button, Callout, Spacer } from '@metorial/ui';
import { RiAddLine, RiNotification3Line } from '@remixicon/react';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useInstanceContext } from '../../lib/dataList';
import { showLimitAlertDialog } from '../../scenes/aiGateway/alerts/form';
import { InstanceRecipientsBox } from '../../scenes/aiGateway/alerts/instanceRecipients';
import { LimitAlertsTable } from '../../scenes/aiGateway/alerts/table';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayEmptyState } from '../../scenes/aiGateway/common/emptyState';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';

let NoRecipientsCallout = ({ instanceId }: { instanceId: string }) => {
  let query = useMemo(
    () => ({
      instanceId,
      scope: ['instance', 'token', 'consumer'] as ('instance' | 'token' | 'consumer')[],
      limit: 100,
      order: 'desc' as const
    }),
    [instanceId]
  );
  let alerts = aiGatewayLimitAlertsLoader.use(query);

  let count = (alerts.data?.items ?? []).filter(
    alert => alert.status == 'no_recipients'
  ).length;
  if (!count) return null;

  return (
    <>
      <Callout color="orange">
        {count == 1
          ? '1 alert has nobody to notify.'
          : `${count} alerts have nobody to notify.`}{' '}
        Add recipients to an alert, or add members below who receive every alert.
      </Callout>
      <Spacer size={16} />
    </>
  );
};

export let AiGatewayAlertsPage = () => {
  let access = useGatewayAccess();
  let ctx = useInstanceContext();
  let instanceId = access.instanceId;

  let addAlert = () => instanceId && showLimitAlertDialog({ instanceId });

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Alerts"
        description="Notify organization members before a limit is reached, not after."
        actions={
          access.canWrite && (
            <Button size="2" iconLeft={<RiAddLine />} onClick={addAlert}>
              Add Alert
            </Button>
          )
        }
      />

      {instanceId && <NoRecipientsCallout instanceId={instanceId} />}

      <LimitAlertsTable
        canWrite={access.canWrite}
        emptyState={() => (
          <GatewayEmptyState
            icon={<RiNotification3Line />}
            eyebrow="Alerts"
            title="Get notified before a limit is hit"
            description="An alert notifies members when usage reaches a share of a limit on the instance, a token or a consumer. The first instance spend limit gets a default alert at 80 and 100% for the member who creates it."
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
                      Set a Limit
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

      {instanceId && (
        <>
          <Spacer size={20} />
          <InstanceRecipientsBox instanceId={instanceId} canWrite={access.canWrite} />
        </>
      )}
    </GatewayContentLayout>
  );
};
