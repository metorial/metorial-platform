import { renderWithLoader } from '@metorial/data-hooks';
import {
  aiGatewayAlertRecipientsLoader,
  useCreateAiGatewayAlertRecipient,
  useDeleteAiGatewayAlertRecipient
} from '@metorial/state';
import { Text } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React, { useMemo } from 'react';
import { MembersField } from './form';
import {
  type GatewayAlertRecipient,
  getAlertRecipientLabel,
  maxLimitAlertMembers
} from './lib';

type Recipients = { items: GatewayAlertRecipient[] };

let RecipientsEditor = ({
  instanceId,
  recipients
}: {
  instanceId: string;
  recipients: Recipients;
}) => {
  let add = useCreateAiGatewayAlertRecipient();
  let remove = useDeleteAiGatewayAlertRecipient();

  let memberRecords = recipients.items.filter(item => item.member);
  let value = memberRecords.map(item => item.member!.id);

  let onChange = (next: string[]) => {
    next
      .filter(memberId => !value.includes(memberId))
      .forEach(memberId => add.mutate({ instanceId, memberId }));

    memberRecords
      .filter(item => !next.includes(item.member!.id))
      .forEach(item => remove.mutate({ instanceId, alertRecipientId: item.id }));
  };

  return (
    <>
      <MembersField
        label="Members"
        description={`Organization members of any role. Up to ${maxLimitAlertMembers}.`}
        value={value}
        initialLabels={Object.fromEntries(
          memberRecords.map(item => [item.member!.id, getAlertRecipientLabel(item)])
        )}
        onChange={onChange}
      />
      <add.RenderError />
      <remove.RenderError />
    </>
  );
};

export let InstanceRecipientsBox = ({
  instanceId,
  canWrite
}: {
  instanceId: string;
  canWrite: boolean;
}) => {
  let query = useMemo(
    () => ({ instanceId, allAlerts: true, limit: 100, order: 'asc' as const }),
    [instanceId]
  );
  let recipients = aiGatewayAlertRecipientsLoader.use(query);

  return (
    <Box
      title="Members Who Receive Every Alert"
      description="Notified for every alert on this instance, including alerts created later."
    >
      {renderWithLoader({ recipients })(({ recipients }) =>
        canWrite ? (
          <RecipientsEditor instanceId={instanceId} recipients={recipients.data} />
        ) : (
          <Text size="2" color={recipients.data.items.length ? undefined : 'gray600'}>
            {recipients.data.items.length
              ? recipients.data.items.map(getAlertRecipientLabel).join(', ')
              : 'Nobody receives every alert.'}
          </Text>
        )
      )}
    </Box>
  );
};
