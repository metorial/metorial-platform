import {
  useCreateAiGatewayAlertRecipient,
  useCurrentOrganization,
  useDeleteAiGatewayAlertRecipient,
  useTestAiGatewayLimitAlert
} from '@metorial/state';
import {
  Button,
  Dialog,
  MultiSelect,
  RenderDate,
  showModal,
  Spacer,
  Text,
  theme,
  toast
} from '@metorial/ui';
import { useDebounced } from '@metorial/use-debounced';
import { RiForbidLine, RiMailCheckLine, RiMailCloseLine } from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import type { DashboardInstanceAiGatewayAlertRecipientsListOutput } from '@metorial/dashboard-sdk';
import { useGatewayMemberOptions } from '../common/entityOptions';
import { joinNames } from './budget';
import {
  describeTrigger,
  describeTriggerDelivery,
  type GatewayLimitAlert,
  type GatewayLimitAlertTrigger
} from './lib';

export type GatewayAlertRecipient =
  DashboardInstanceAiGatewayAlertRecipientsListOutput['items'][number];

let maxRecipients = 50;

let Columns = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));

  & > div {
    padding: 16px;
  }

  & > div + div {
    border-left: 1px solid ${theme.colors.gray300};
  }

  @media (max-width: 800px) {
    grid-template-columns: minmax(0, 1fr);

    & > div + div {
      border-left: none;
      border-top: 1px solid ${theme.colors.gray300};
    }
  }
`;

let ColumnHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 26px;
`;

let Event = styled.div`
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr) auto;
  gap: 10px;
  padding: 6px 0;

  svg {
    width: 15px;
    height: 15px;
    margin-top: 2px;
    color: ${theme.colors.gray600};
  }
`;

export let recipientName = (recipient: GatewayAlertRecipient) =>
  recipient.member ? recipient.member.name || recipient.member.email : 'Removed member';

let RecipientsField = ({
  value,
  initialLabels,
  onChange
}: {
  value: string[];
  initialLabels: Record<string, string>;
  onChange: (value: string[]) => void;
}) => {
  let organization = useCurrentOrganization();
  let [search, setSearch] = useState('');
  let debouncedSearch = useDebounced(search, 300);
  let members = useGatewayMemberOptions(organization.data?.id, { search: debouncedSearch });
  let [labels, setLabels] = useState(initialLabels);

  return (
    <MultiSelect
      label="Members"
      description={`Organization members of any role. Up to ${maxRecipients}.`}
      placeholder="Search members"
      searchable
      searchPlaceholder="Search members"
      onSearchChange={setSearch}
      isLoading={members.isLoading}
      empty={search ? 'No matching members.' : 'No members available.'}
      items={members.items.map(member => ({
        id: member.id,
        label: member.label,
        description: member.description
      }))}
      valueLabels={labels}
      value={value}
      onChange={next => {
        setLabels(current => ({
          ...current,
          ...Object.fromEntries(members.items.map(member => [member.id, member.label]))
        }));
        onChange(next);
      }}
    />
  );
};

export let showRecipientsDialog = (opts: {
  instanceId: string;
  recipients: GatewayAlertRecipient[];
}) =>
  showModal(({ dialogProps, close }) => {
    let add = useCreateAiGatewayAlertRecipient();
    let remove = useDeleteAiGatewayAlertRecipient();
    let current = opts.recipients.filter(recipient => recipient.member);
    let [value, setValue] = useState(current.map(recipient => recipient.member!.id));

    let isSaving = add.isLoading || remove.isLoading;
    let tooMany = value.length > maxRecipients;

    let save = async () => {
      let currentIds = new Set(current.map(recipient => recipient.member!.id));
      let next = new Set(value);

      let results = await Promise.all([
        ...value
          .filter(memberId => !currentIds.has(memberId))
          .map(memberId => add.mutate({ instanceId: opts.instanceId, memberId })),
        ...current
          .filter(recipient => !next.has(recipient.member!.id))
          .map(recipient =>
            remove.mutate({ instanceId: opts.instanceId, alertRecipientId: recipient.id })
          )
      ]);

      if (results.every(([res]) => res)) close();
    };

    return (
      <Dialog.Wrapper {...dialogProps} width={520}>
        <Dialog.Title>Who Gets Emailed</Dialog.Title>
        <Dialog.Description>
          These members get an email for every limit in this instance, including limits added
          later. They also get an in-app notification, depending on their notification
          settings.
        </Dialog.Description>

        <RecipientsField
          value={value}
          initialLabels={Object.fromEntries(
            current.map(recipient => [recipient.member!.id, recipientName(recipient)])
          )}
          onChange={setValue}
        />

        <Spacer size={16} />

        <add.RenderError />
        <remove.RenderError />

        <Dialog.Actions>
          <Button type="button" size="2" variant="outline" disabled={isSaving} onClick={close}>
            Cancel
          </Button>
          <Button size="2" disabled={tooMany} loading={isSaving} onClick={save}>
            Save
          </Button>
        </Dialog.Actions>
      </Dialog.Wrapper>
    );
  });

let TestButton = ({ instanceId, alert }: { instanceId: string; alert: GatewayLimitAlert }) => {
  let test = useTestAiGatewayLimitAlert();

  return (
    <>
      <Button
        size="1"
        variant="ghost"
        loading={test.isLoading}
        success={test.isSuccess}
        onClick={async () => {
          let [res] = await test.mutate({ instanceId, limitAlertId: alert.id });
          if (res) toast.success('Test email sent to you');
        }}
      >
        Send Test Email
      </Button>
      <test.RenderError />
    </>
  );
};

let triggerIcon = (trigger: GatewayLimitAlertTrigger) => {
  if (trigger.deliveryError) return <RiMailCloseLine />;
  if (trigger.threshold >= 100 && trigger.enforced) return <RiForbidLine />;
  return <RiMailCheckLine />;
};

export let NotificationsSection = ({
  instanceId,
  recipients,
  alerts,
  triggers,
  budgetId,
  testAlert,
  canWrite
}: {
  instanceId: string;
  recipients: GatewayAlertRecipient[];
  alerts: GatewayLimitAlert[];
  triggers: GatewayLimitAlertTrigger[];
  budgetId: string | null;
  testAlert: GatewayLimitAlert | null;
  canWrite: boolean;
}) => {
  let names = recipients.map(recipientName);
  let alertsById = new Map(alerts.map(alert => [alert.id, alert]));
  let notified = triggers.filter(trigger => trigger.notified);

  return (
    <Columns>
      <div>
        <ColumnHeader>
          <Text size="2" weight="strong">
            Who gets emailed
          </Text>
          {canWrite && (
            <Button
              size="1"
              variant="outline"
              onClick={() => showRecipientsDialog({ instanceId, recipients })}
            >
              {names.length ? 'Change' : 'Add People'}
            </Button>
          )}
        </ColumnHeader>

        <Spacer size={4} />

        {names.length ? (
          <Text size="2" color="gray650">
            {joinNames(names)}, for every limit on this page.
          </Text>
        ) : (
          <Text size="2" color="orange900">
            Nobody gets emailed yet, so alerts go unnoticed.
          </Text>
        )}
      </div>

      <div>
        <ColumnHeader>
          <Text size="2" weight="strong">
            Recent
          </Text>
          {testAlert && <TestButton instanceId={instanceId} alert={testAlert} />}
        </ColumnHeader>

        <Spacer size={4} />

        {notified.length ? (
          notified.map(trigger => (
            <Event key={trigger.id}>
              {triggerIcon(trigger)}
              <div>
                <Text size="2">
                  {describeTrigger(
                    trigger,
                    trigger.limitAlertId ? alertsById.get(trigger.limitAlertId) : undefined,
                    budgetId
                  )}
                </Text>
                <Text size="1" color="gray600">
                  {describeTriggerDelivery(trigger)}
                </Text>
              </div>
              <Text size="1" color="gray600">
                <RenderDate date={trigger.createdAt} format="date" />
              </Text>
            </Event>
          ))
        ) : (
          <Text size="2" color="gray600">
            Nothing sent yet.
          </Text>
        )}
      </div>
    </Columns>
  );
};
