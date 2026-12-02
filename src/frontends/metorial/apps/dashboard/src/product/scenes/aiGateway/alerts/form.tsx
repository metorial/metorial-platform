import { useForm } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import {
  aiGatewayAlertRecipientsLoader,
  aiGatewayLimitsLoader,
  useCreateAiGatewayAlertRecipient,
  useCreateAiGatewayLimitAlert,
  useCurrentOrganization,
  useDeleteAiGatewayAlertRecipient,
  useUpdateAiGatewayLimitAlert
} from '@metorial/state';
import {
  Button,
  Callout,
  Dialog,
  Error as FieldError,
  Input,
  InputDescription,
  InputLabel,
  MultiSelect,
  NumberInput,
  OptionToggle,
  Select,
  showModal,
  Spacer,
  Switch
} from '@metorial/ui';
import { useDebounced } from '@metorial/use-debounced';
import { RiCheckLine } from '@remixicon/react';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayMemberOptions } from '../common/entityOptions';
import { tokenHref, withGatewayQuery } from '../common/links';
import { ConsumerPicker, TokenPicker } from '../common/pickers';
import {
  defaultLimitAlertThresholds,
  formatAlertLimit,
  getMembersError,
  getThresholdsError,
  type GatewayLimitAlert,
  isValidThreshold,
  type LimitAlertScope,
  limitAlertThresholdPresets,
  sortThresholds,
  toggleThreshold
} from './lib';
import { AlertTarget } from './summary';

export type LimitAlertPrefill = {
  scope?: LimitAlertScope;
  tokenId?: string;
  tokenName?: string;
  consumerId?: string;
  consumerName?: string;
  limitId?: string;
};

let alertScopes: { id: LimitAlertScope; label: string }[] = [
  { id: 'instance', label: 'Instance' },
  { id: 'token', label: 'Token' },
  { id: 'consumer', label: 'Consumer' }
];

let Field = styled.div`
  display: flex;
  flex-direction: column;
`;

let Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
`;

let CustomThreshold = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 6px;
  width: 150px;
`;

let ThresholdsField = ({
  value,
  onChange
}: {
  value: number[];
  onChange: (value: number[]) => void;
}) => {
  let [custom, setCustom] = useState<number | null>(null);
  let options = sortThresholds([...limitAlertThresholdPresets, ...value]);
  let error = getThresholdsError(value);

  let addCustom = () => {
    if (!isValidThreshold(custom)) return;
    onChange(sortThresholds([...value, custom]));
    setCustom(null);
  };

  return (
    <Field>
      <InputLabel>Notify At</InputLabel>
      <InputDescription>
        Percent of the limit. Each threshold notifies once per limit period. Up to 5.
      </InputDescription>
      <Chips>
        {options.map(threshold => {
          let selected = value.includes(threshold);

          return (
            <Button
              key={threshold}
              type="button"
              size="1"
              variant={selected ? 'soft' : 'outline'}
              iconLeft={selected ? <RiCheckLine /> : undefined}
              aria-pressed={selected}
              onClick={() => onChange(toggleThreshold(value, threshold))}
            >
              {`${threshold}%`}
            </Button>
          );
        })}

        <CustomThreshold>
          <NumberInput
            label="Custom Threshold"
            hideLabel
            size="1"
            min={1}
            max={100}
            step={1}
            unit="%"
            placeholder="Custom"
            value={custom}
            onChange={setCustom}
          />
          <Button
            type="button"
            size="1"
            variant="outline"
            disabled={!isValidThreshold(custom) || value.includes(custom!)}
            onClick={addCustom}
          >
            Add
          </Button>
        </CustomThreshold>
      </Chips>
      {error && (
        <FieldError style={{ marginTop: 6 }} size={12}>
          {error}
        </FieldError>
      )}
    </Field>
  );
};

export let MembersField = ({
  value,
  initialLabels,
  onChange,
  label = 'Members',
  description = 'Organization members to notify, of any role. Up to 50.'
}: {
  value: string[];
  initialLabels: Record<string, string>;
  onChange: (value: string[]) => void;
  label?: string;
  description?: string;
}) => {
  let organization = useCurrentOrganization();
  let [search, setSearch] = useState('');
  let debouncedSearch = useDebounced(search, 300);
  let members = useGatewayMemberOptions(organization.data?.id, { search: debouncedSearch });
  let [labels, setLabels] = useState(initialLabels);

  return (
    <MultiSelect
      label={label}
      description={description}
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

let useTargetLimits = (
  instanceId: string,
  scope: LimitAlertScope,
  tokenId: string,
  consumerId: string
) => {
  let target = scope == 'instance' ? 'instance' : scope == 'token' ? tokenId : consumerId;
  let limits = aiGatewayLimitsLoader.use(
    target
      ? {
          instanceId,
          scope,
          tokenId: scope == 'token' ? tokenId : undefined,
          consumerId: scope == 'consumer' ? consumerId : undefined,
          limit: 100,
          order: 'asc'
        }
      : null
  );

  return {
    limits: target ? (limits.data?.items ?? []) : [],
    isLoading: !!target && limits.isLoading
  };
};

let NoLimitCallout = ({
  scope,
  tokenId,
  consumerId
}: {
  scope: LimitAlertScope;
  tokenId: string;
  consumerId: string;
}) => {
  let ctx = useInstanceContext();
  let limitsPath = Paths.instance.aiGateway.limits(
    ctx.organization,
    ctx.project,
    ctx.instance
  );

  let href =
    scope == 'token'
      ? tokenHref(ctx, tokenId)
      : scope == 'consumer'
        ? withGatewayQuery(limitsPath, { consumer: consumerId })
        : limitsPath;

  let noun =
    scope == 'instance' ? 'The instance' : scope == 'token' ? 'This token' : 'This consumer';

  return (
    <Callout
      color="gray"
      action={
        <Link to={href}>
          <Button as="span" size="1" variant="outline">
            Set a Limit
          </Button>
        </Link>
      }
    >
      {noun} has no limits. Alerts fire at a percentage of one.
    </Callout>
  );
};

let useAlertRecipientRecords = (instanceId: string, alert: GatewayLimitAlert | undefined) => {
  let recipients = aiGatewayAlertRecipientsLoader.use(
    alert ? { instanceId, limitAlertId: alert.id, limit: 100 } : null
  );

  return {
    items: recipients.data?.items ?? [],
    isLoading: !!alert && recipients.isLoading
  };
};

export let showLimitAlertDialog = (opts: {
  instanceId: string;
  alert?: GatewayLimitAlert;
  prefill?: LimitAlertPrefill;
}) =>
  showModal(({ dialogProps, close }) => {
    let alert = opts.alert;
    let prefill = opts.prefill ?? {};
    let create = useCreateAiGatewayLimitAlert();
    let update = useUpdateAiGatewayLimitAlert();
    let addRecipient = useCreateAiGatewayAlertRecipient();
    let removeRecipient = useDeleteAiGatewayAlertRecipient();
    let recipients = useAlertRecipientRecords(opts.instanceId, alert);
    let mutator = alert ? update : create;

    let form = useForm({
      initialValues: {
        scope: alert?.scope ?? prefill.scope ?? ('instance' as LimitAlertScope),
        tokenId: prefill.tokenId ?? '',
        consumerId: prefill.consumerId ?? '',
        limitId: prefill.limitId ?? '',
        name: alert?.name ?? '',
        thresholds: alert?.thresholds ?? defaultLimitAlertThresholds,
        memberIds: alert?.recipients.map(member => member.id) ?? ([] as string[]),
        enabled: alert?.enabled ?? true
      },
      onSubmit: async values => {
        if (getThresholdsError(values.thresholds) || getMembersError(values.memberIds)) return;

        let name = values.name.trim();

        if (!alert) {
          let [res] = await create.mutate({
            instanceId: opts.instanceId,
            limitId: values.limitId,
            name: name || undefined,
            thresholds: values.thresholds,
            enabled: values.enabled,
            memberIds: values.memberIds
          });

          if (res) close();
          return;
        }

        let [res] = await update.mutate({
          instanceId: opts.instanceId,
          limitAlertId: alert.id,
          name: name || null,
          thresholds: values.thresholds,
          enabled: values.enabled
        });
        if (!res) return;

        let current = new Set(recipients.items.map(item => item.member?.id));
        let next = new Set(values.memberIds);

        let results = await Promise.all([
          ...values.memberIds
            .filter(memberId => !current.has(memberId))
            .map(memberId =>
              addRecipient.mutate({
                instanceId: opts.instanceId,
                limitAlertId: alert.id,
                memberId
              })
            ),
          ...recipients.items
            .filter(item => item.member && !next.has(item.member.id))
            .map(item =>
              removeRecipient.mutate({
                instanceId: opts.instanceId,
                alertRecipientId: item.id
              })
            )
        ]);

        if (results.every(([result]) => result)) close();
      }
    });

    let { scope, tokenId, consumerId, limitId } = form.values;
    let target = useTargetLimits(opts.instanceId, scope, tokenId, consumerId);
    let hasTarget = scope == 'instance' || (scope == 'token' ? !!tokenId : !!consumerId);
    let membersError = getMembersError(form.values.memberIds);

    let limitIds = target.limits.map(limit => limit.id).join(',');
    useEffect(() => {
      if (alert || target.isLoading) return;
      if (target.limits.some(limit => limit.id == limitId)) return;
      form.setFieldValue('limitId', target.limits[0]?.id ?? '');
    }, [limitIds, target.isLoading]);

    let canSubmit =
      !getThresholdsError(form.values.thresholds) &&
      !membersError &&
      !recipients.isLoading &&
      (!!alert || (hasTarget && !!limitId));

    let isSaving = mutator.isLoading || addRecipient.isLoading || removeRecipient.isLoading;

    return (
      <Dialog.Wrapper {...dialogProps} width={540}>
        <Dialog.Title>{alert ? 'Edit Alert' : 'Add Alert'}</Dialog.Title>
        <Dialog.Description>
          Recipients get an in-app notification and an email, depending on their notification
          settings. Members set to receive every alert are notified as well.
        </Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          {alert ? (
            <Field>
              <InputLabel>Limit</InputLabel>
              <AlertTarget alert={alert} />
            </Field>
          ) : (
            <>
              <OptionToggle
                label="Scope"
                items={alertScopes}
                value={scope}
                size="2"
                onChange={value => form.setFieldValue('scope', value as LimitAlertScope)}
              />

              {scope == 'token' && (
                <>
                  <Spacer size={12} />
                  <TokenPicker
                    instanceId={opts.instanceId}
                    value={tokenId || null}
                    valueLabel={tokenId == prefill.tokenId ? prefill.tokenName : undefined}
                    onChange={value => form.setFieldValue('tokenId', value ?? '')}
                  />
                </>
              )}

              {scope == 'consumer' && (
                <>
                  <Spacer size={12} />
                  <ConsumerPicker
                    instanceId={opts.instanceId}
                    value={consumerId || null}
                    valueLabel={
                      consumerId == prefill.consumerId ? prefill.consumerName : undefined
                    }
                    onChange={value => form.setFieldValue('consumerId', value ?? '')}
                  />
                </>
              )}

              {hasTarget && !target.isLoading && (
                <>
                  <Spacer size={12} />
                  {target.limits.length ? (
                    <Select
                      label="Limit"
                      items={target.limits.map(limit => ({
                        id: limit.id,
                        label: `${formatAlertLimit(limit)}${limit.mode == 'monitor' ? ' · Monitor' : ''}`
                      }))}
                      value={limitId}
                      onChange={value => form.setFieldValue('limitId', value)}
                    />
                  ) : (
                    <NoLimitCallout scope={scope} tokenId={tokenId} consumerId={consumerId} />
                  )}
                </>
              )}
            </>
          )}

          <Spacer size={16} />

          <Input
            label="Name"
            placeholder="Name (optional)"
            value={form.values.name}
            onChange={event => form.setFieldValue('name', event.target.value)}
          />

          <Spacer size={16} />

          <ThresholdsField
            value={form.values.thresholds}
            onChange={value => form.setFieldValue('thresholds', value)}
          />

          <Spacer size={16} />

          <MembersField
            value={form.values.memberIds}
            initialLabels={Object.fromEntries(
              (alert?.recipients ?? []).map(member => [member.id, member.name || member.email])
            )}
            onChange={value => form.setFieldValue('memberIds', value)}
          />
          {membersError && (
            <FieldError style={{ marginTop: 6 }} size={12}>
              {membersError}
            </FieldError>
          )}

          <Spacer size={16} />

          <Switch
            label="Enabled"
            checked={form.values.enabled}
            onCheckedChange={value => form.setFieldValue('enabled', value)}
          />

          <Spacer size={16} />

          <mutator.RenderError />
          <addRecipient.RenderError />
          <removeRecipient.RenderError />

          <Dialog.Actions>
            <Button
              type="button"
              variant="outline"
              size="2"
              disabled={isSaving}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="2"
              disabled={!canSubmit}
              loading={isSaving}
              success={mutator.isSuccess}
            >
              {alert ? 'Save' : 'Add Alert'}
            </Button>
          </Dialog.Actions>
        </form>
      </Dialog.Wrapper>
    );
  });
