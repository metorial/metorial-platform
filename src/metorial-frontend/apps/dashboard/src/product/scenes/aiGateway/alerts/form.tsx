import { useForm } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import {
  useAiGatewayConfig,
  useAiGatewayConsumerLimits,
  useAiGatewayToken,
  useCreateAiGatewaySpendAlert,
  useCurrentOrganization,
  useUpdateAiGatewaySpendAlertById
} from '@metorial/state';
import {
  Button,
  Callout,
  Dialog,
  Error as FieldError,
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
import { formatLimit } from '../common/format';
import { tokenHref, withGatewayQuery } from '../common/links';
import { ConsumerPicker, TokenPicker } from '../common/pickers';
import {
  defaultSpendAlertThresholds,
  getRecipientsError,
  getSpendLimits,
  getThresholdsError,
  type GatewaySpendAlert,
  isValidThreshold,
  sortThresholds,
  type SpendAlertScope,
  spendAlertScopes,
  spendAlertThresholdPresets,
  toggleThreshold
} from './lib';
import { SpendAlertTarget } from './summary';

export type SpendAlertPrefill = {
  scope?: SpendAlertScope;
  tokenId?: string;
  tokenName?: string;
  consumerId?: string;
  consumerName?: string;
  limitId?: string;
};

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
  let options = sortThresholds([...spendAlertThresholdPresets, ...value]);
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

let MembersField = ({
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
      description="Organization members to notify, of any role. Up to 50."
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

let useTargetSpendLimits = (
  instanceId: string,
  scope: SpendAlertScope,
  tokenId: string,
  consumerId: string
) => {
  let config = useAiGatewayConfig(scope == 'instance' ? instanceId : null);
  let token = useAiGatewayToken(instanceId, scope == 'token' && tokenId ? tokenId : null);
  let consumer = useAiGatewayConsumerLimits(
    instanceId,
    scope == 'consumer' && consumerId ? consumerId : null
  );

  let source = scope == 'instance' ? config : scope == 'token' ? token : consumer;
  let target = scope == 'instance' ? 'instance' : scope == 'token' ? tokenId : consumerId;

  return {
    limits: target ? getSpendLimits(source.data?.limits) : [],
    isLoading: !!target && source.isLoading
  };
};

let NoSpendLimitCallout = ({
  scope,
  tokenId,
  consumerId
}: {
  scope: SpendAlertScope;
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
            Set a Spend Limit
          </Button>
        </Link>
      }
    >
      {noun} has no spend limit. Alerts fire at a percentage of one.
    </Callout>
  );
};

export let showSpendAlertDialog = (opts: {
  instanceId: string;
  alert?: GatewaySpendAlert;
  prefill?: SpendAlertPrefill;
}) =>
  showModal(({ dialogProps, close }) => {
    let alert = opts.alert;
    let prefill = opts.prefill ?? {};
    let create = useCreateAiGatewaySpendAlert();
    let update = useUpdateAiGatewaySpendAlertById();
    let mutator = alert ? update : create;

    let form = useForm({
      initialValues: {
        scope: alert?.scope ?? prefill.scope ?? ('instance' as SpendAlertScope),
        tokenId: prefill.tokenId ?? '',
        consumerId: prefill.consumerId ?? '',
        limitId: prefill.limitId ?? '',
        thresholds: alert?.thresholds ?? defaultSpendAlertThresholds,
        notifyAdmins: alert?.notifyAdmins ?? true,
        memberIds: alert?.members.map(member => member.id) ?? ([] as string[]),
        enabled: alert?.enabled ?? true
      },
      onSubmit: async values => {
        if (getThresholdsError(values.thresholds)) return;
        if (getRecipientsError(values.notifyAdmins, values.memberIds)) return;

        let recipients = {
          thresholds: values.thresholds,
          notifyAdmins: values.notifyAdmins,
          memberIds: values.memberIds,
          enabled: values.enabled
        };

        let [res] = alert
          ? await update.mutate({
              instanceId: opts.instanceId,
              spendAlertId: alert.id,
              ...recipients
            })
          : await create.mutate({
              instanceId: opts.instanceId,
              scope: values.scope,
              limitId: values.limitId,
              tokenId: values.scope == 'token' ? values.tokenId : undefined,
              consumerId: values.scope == 'consumer' ? values.consumerId : undefined,
              ...recipients
            });

        if (res) close();
      }
    });

    let { scope, tokenId, consumerId, limitId } = form.values;
    let target = useTargetSpendLimits(opts.instanceId, scope, tokenId, consumerId);
    let hasTarget = scope == 'instance' || (scope == 'token' ? !!tokenId : !!consumerId);
    let recipientsError = getRecipientsError(form.values.notifyAdmins, form.values.memberIds);

    let limitIds = target.limits.map(limit => limit.id).join(',');
    useEffect(() => {
      if (alert || target.isLoading) return;
      if (target.limits.some(limit => limit.id == limitId)) return;
      form.setFieldValue('limitId', target.limits[0]?.id ?? '');
    }, [limitIds, target.isLoading]);

    let canSubmit =
      !getThresholdsError(form.values.thresholds) &&
      !recipientsError &&
      (!!alert || (hasTarget && !!limitId));

    return (
      <Dialog.Wrapper {...dialogProps} width={540}>
        <Dialog.Title>{alert ? 'Edit Spend Alert' : 'Add Spend Alert'}</Dialog.Title>
        <Dialog.Description>
          Recipients get an in-app notification and an email, depending on their notification
          settings.
        </Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          {alert ? (
            <Field>
              <InputLabel>Limit</InputLabel>
              <SpendAlertTarget alert={alert} />
            </Field>
          ) : (
            <>
              <OptionToggle
                label="Scope"
                items={spendAlertScopes}
                value={scope}
                size="2"
                onChange={value => form.setFieldValue('scope', value as SpendAlertScope)}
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
                      label="Spend Limit"
                      items={target.limits.map(limit => ({
                        id: limit.id,
                        label: `${formatLimit(limit)}${limit.mode == 'monitor' ? ' · Monitor' : ''}`
                      }))}
                      value={limitId}
                      onChange={value => form.setFieldValue('limitId', value)}
                    />
                  ) : (
                    <NoSpendLimitCallout
                      scope={scope}
                      tokenId={tokenId}
                      consumerId={consumerId}
                    />
                  )}
                </>
              )}
            </>
          )}

          <Spacer size={16} />

          <ThresholdsField
            value={form.values.thresholds}
            onChange={value => form.setFieldValue('thresholds', value)}
          />

          <Spacer size={16} />

          <Switch
            label="All Organization Admins"
            description="Notify every admin, including admins added later."
            checked={form.values.notifyAdmins}
            onCheckedChange={value => form.setFieldValue('notifyAdmins', value)}
          />

          <Spacer size={12} />

          <MembersField
            value={form.values.memberIds}
            initialLabels={Object.fromEntries(
              (alert?.members ?? []).map(member => [member.id, member.name || member.email])
            )}
            onChange={value => form.setFieldValue('memberIds', value)}
          />
          {recipientsError && (
            <FieldError style={{ marginTop: 6 }} size={12}>
              {recipientsError}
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

          <Dialog.Actions>
            <Button
              type="button"
              variant="outline"
              size="2"
              disabled={mutator.isLoading}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="2"
              disabled={!canSubmit}
              loading={mutator.isLoading}
              success={mutator.isSuccess}
            >
              {alert ? 'Save' : 'Add Alert'}
            </Button>
          </Dialog.Actions>
        </form>
      </Dialog.Wrapper>
    );
  });
