import { useForm } from '@metorial/data-hooks';
import { useAiGatewayLogDrain, useCreateAiGatewayLogDrain } from '@metorial/state';
import {
  Button,
  Checkbox,
  Dialog,
  Error,
  Input,
  OptionToggle,
  Select,
  showModal,
  Spacer,
  Text,
  theme,
  toast
} from '@metorial/ui';
import {
  RiAddLine,
  RiCloseLine,
  RiDatabase2Line,
  RiLineChartLine,
  RiShareCircleLine,
  RiTerminalBoxLine,
  RiWebhookLine
} from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { defaultGatewayFilterFields, GatewayFilterBar } from '../common/filter/filterBar';
import type { GatewayUsageFilterField } from '../common/filter/types';
import {
  datadogSites,
  type DrainFormErrors,
  type DrainFormValues,
  type DrainProvider,
  drainProviderLabels,
  drainProviders,
  drainToFormValues,
  emptyDrainFormValues,
  type GatewayLogDrain,
  getDrainFormErrors,
  maxOtlpHeaders,
  type OtlpProtocol,
  type S3AuthMode,
  toDrainCreateBody,
  toDrainUpdateBody
} from './drainFields';
import { showSigningSecretDialog } from './signingSecretDialog';

export let drainProviderIcons: Record<DrainProvider, React.ReactNode> = {
  webhook: <RiWebhookLine />,
  otlp: <RiShareCircleLine />,
  datadog: <RiLineChartLine />,
  splunk: <RiTerminalBoxLine />,
  s3: <RiDatabase2Line />
};

let drainFilterFields: GatewayUsageFilterField[] = [
  ...defaultGatewayFilterFields,
  'ruleId',
  'guardrailCheck',
  'guardrailAction'
];

let ProviderGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 8px;
`;

let ProviderCard = styled.button<{ $selected: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 12px;
  border: 1px solid ${p => (p.$selected ? theme.colors.blue900 : theme.colors.gray400)};
  border-radius: 8px;
  background: ${p => (p.$selected ? theme.colors.blue100 : theme.colors.background)};
  box-shadow: ${p => (p.$selected ? `0 0 0 1px ${theme.colors.blue900}` : 'none')};
  text-align: left;
  cursor: pointer;
  color: ${theme.colors.gray900};

  svg {
    width: 18px;
    height: 18px;
    color: ${theme.colors.gray800};
  }
`;

let Fields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

let Row = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
`;

let HeaderRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) auto;
  gap: 8px;
  align-items: center;
`;

let SectionLabel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

let FieldError = ({ error }: { error?: string }) =>
  error ? (
    <Error style={{ marginTop: 6 }} size={12}>
      {error}
    </Error>
  ) : null;

let secretHintText = (drain: GatewayLogDrain | null, label: string) =>
  drain?.secretHint
    ? `Current ${label}: ${drain.secretHint}. Leave empty to keep it.`
    : undefined;

let ProviderFields = ({
  values,
  errors,
  drain,
  set
}: {
  values: DrainFormValues;
  errors: DrainFormErrors;
  drain: GatewayLogDrain | null;
  set: <K extends keyof DrainFormValues>(key: K, value: DrainFormValues[K]) => void;
}) => {
  let editing = !!drain;
  let input = (
    key: keyof DrainFormValues,
    props: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'>
  ) => (
    <div>
      <Input
        size="2"
        {...props}
        value={values[key] as string}
        error={!!errors[key]}
        onChange={event => set(key, event.target.value as never)}
      />
      <FieldError error={errors[key]} />
    </div>
  );

  if (values.provider == 'webhook') {
    return (
      <Fields>
        {input('webhookUrl', {
          label: 'URL',
          placeholder: 'https://example.com/hooks/metorial',
          description: 'Receives POST requests with batches of request logs as JSON.'
        })}
        {!editing ? (
          <Text size="1" color="gray600">
            A signing secret is generated when you add the drain and shown once.
          </Text>
        ) : null}
      </Fields>
    );
  }

  if (values.provider == 'otlp') {
    let updateHeader = (index: number, patch: Partial<{ name: string; value: string }>) =>
      set(
        'otlpHeaders',
        values.otlpHeaders.map((row, i) => (i == index ? { ...row, ...patch } : row))
      );

    return (
      <Fields>
        <Row>
          {input('otlpEndpoint', {
            label: 'Endpoint',
            placeholder: 'https://api.honeycomb.io'
          })}
          <Select
            label="Protocol"
            size="2"
            value={values.otlpProtocol}
            onChange={value => set('otlpProtocol', value as OtlpProtocol)}
            items={[
              { id: 'http/protobuf', label: 'HTTP/Protobuf' },
              { id: 'http/json', label: 'HTTP/JSON' }
            ]}
          />
        </Row>

        <div>
          <SectionLabel>
            <Text size="2" weight="medium">
              Headers
            </Text>
            <Text size="1" color="gray600">
              {editing
                ? 'Values are hidden. Leave them empty to keep the current headers; changing any header replaces all of them.'
                : 'Sent with every export request, such as an API key header. Stored encrypted.'}
            </Text>
          </SectionLabel>
          <Spacer size={8} />

          <Fields style={{ gap: 8 }}>
            {values.otlpHeaders.map((row, index) => (
              <HeaderRow key={index}>
                <Input
                  label="Header name"
                  hideLabel
                  size="2"
                  placeholder="x-honeycomb-team"
                  value={row.name}
                  onChange={event => updateHeader(index, { name: event.target.value })}
                />
                <Input
                  label="Header value"
                  hideLabel
                  size="2"
                  type="password"
                  autoComplete="off"
                  placeholder={editing && row.name ? '••••••••' : 'Value'}
                  value={row.value}
                  onChange={event => updateHeader(index, { value: event.target.value })}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="2"
                  iconLeft={<RiCloseLine />}
                  title="Remove header"
                  onClick={() =>
                    set(
                      'otlpHeaders',
                      values.otlpHeaders.length == 1
                        ? [{ name: '', value: '' }]
                        : values.otlpHeaders.filter((_, i) => i != index)
                    )
                  }
                />
              </HeaderRow>
            ))}
          </Fields>

          <FieldError error={errors.otlpHeaders} />
          <Spacer size={8} />

          <Button
            type="button"
            variant="outline"
            size="1"
            iconLeft={<RiAddLine />}
            disabled={values.otlpHeaders.length >= maxOtlpHeaders}
            onClick={() =>
              set('otlpHeaders', [...values.otlpHeaders, { name: '', value: '' }])
            }
          >
            Add Header
          </Button>
        </div>
      </Fields>
    );
  }

  if (values.provider == 'datadog') {
    return (
      <Fields>
        <Row>
          <div>
            <Select
              label="Site"
              size="2"
              value={values.datadogSite}
              onChange={value => set('datadogSite', value)}
              items={datadogSites.map(site => ({ id: site, label: site }))}
            />
            <FieldError error={errors.datadogSite} />
          </div>
          {input('datadogService', { label: 'Service', placeholder: 'ai-gateway' })}
        </Row>
        {input('datadogTags', {
          label: 'Tags',
          placeholder: 'env:prod, team:platform',
          description: 'Comma-separated, up to 50.'
        })}
        {input('datadogApiKey', {
          label: 'API Key',
          type: 'password',
          autoComplete: 'off',
          description: secretHintText(drain, 'key')
        })}
      </Fields>
    );
  }

  if (values.provider == 'splunk') {
    return (
      <Fields>
        {input('splunkUrl', {
          label: 'HEC URL',
          placeholder: 'https://splunk.example.com:8088/services/collector/event'
        })}
        <Row>
          {input('splunkIndex', { label: 'Index', placeholder: 'Optional' })}
          {input('splunkSource', { label: 'Source', placeholder: 'Optional' })}
        </Row>
        {input('splunkToken', {
          label: 'HEC Token',
          type: 'password',
          autoComplete: 'off',
          description: secretHintText(drain, 'token')
        })}
      </Fields>
    );
  }

  return (
    <Fields>
      <Row>
        {input('s3Bucket', { label: 'Bucket', placeholder: 'my-gateway-logs' })}
        {input('s3Region', { label: 'Region', placeholder: 'us-east-1' })}
      </Row>
      <Row>
        {input('s3Prefix', { label: 'Prefix', placeholder: 'ai-gateway/' })}
        {input('s3Endpoint', {
          label: 'Custom Endpoint',
          placeholder: 'For S3-compatible stores'
        })}
      </Row>

      <OptionToggle
        label="Credentials"
        description={
          drain?.secretHint
            ? `Current: ${drain.secretHint}. Leave the fields empty to keep it.`
            : undefined
        }
        size="2"
        value={values.s3AuthMode}
        onChange={value => set('s3AuthMode', value as S3AuthMode)}
        items={[
          { id: 'keys', label: 'Access Keys' },
          { id: 'role', label: 'IAM Role' }
        ]}
      />

      {values.s3AuthMode == 'keys' ? (
        <Row>
          {input('s3AccessKeyId', { label: 'Access Key ID', autoComplete: 'off' })}
          {input('s3SecretAccessKey', {
            label: 'Secret Access Key',
            type: 'password',
            autoComplete: 'off'
          })}
        </Row>
      ) : (
        <Row>
          {input('s3RoleArn', {
            label: 'Role ARN',
            placeholder: 'arn:aws:iam::123456789012:role/metorial-drain'
          })}
          {input('s3ExternalId', { label: 'External ID', placeholder: 'Optional' })}
        </Row>
      )}
    </Fields>
  );
};

let DrainForm = ({
  instanceId,
  drain,
  close
}: {
  instanceId: string;
  drain: GatewayLogDrain | null;
  close: () => void;
}) => {
  let access = useGatewayAccess();
  let create = useCreateAiGatewayLogDrain();
  let update = useAiGatewayLogDrain(instanceId, drain?.id).useUpdateMutator();
  let saving = create.isLoading || update.isLoading;

  let form = useForm<DrainFormValues, {}>({
    initialValues: drain ? drainToFormValues(drain) : emptyDrainFormValues(),
    validate: values => getDrainFormErrors(values, drain) as any,
    onSubmit: async values => {
      if (drain) {
        let [res] = await update.mutate(
          toDrainUpdateBody(values, drain, { canReadLogs: access.canReadLogs })
        );
        if (!res) return;

        toast.success('Drain saved');
        close();
        return;
      }

      let [res] = await create.mutate({
        instanceId,
        ...toDrainCreateBody(values, { canReadLogs: access.canReadLogs })
      });
      if (!res) return;

      close();
      if (res.signingSecret) {
        showSigningSecretDialog({ secret: res.signingSecret, drainName: res.name });
      } else {
        toast.success('Drain added');
      }
    }
  });

  let values = form.values;
  let errors = (form.submitCount > 0 ? form.errors : {}) as DrainFormErrors;
  let set = <K extends keyof DrainFormValues>(key: K, value: DrainFormValues[K]) =>
    form.setFieldValue(key, value);

  return (
    <form onSubmit={form.handleSubmit}>
      <Dialog.Title>{drain ? `Edit ${drain.name}` : 'Add Drain'}</Dialog.Title>
      <Dialog.Description>
        {drain
          ? `${drainProviderLabels[drain.provider]} drain. The destination type can't be changed.`
          : 'Stream request logs to your own tools as requests complete. Only requests made after the drain is added are sent; use an export for earlier ones.'}
      </Dialog.Description>

      {!drain ? (
        <>
          <ProviderGrid role="radiogroup" aria-label="Destination">
            {drainProviders.map(provider => (
              <ProviderCard
                key={provider.id}
                type="button"
                role="radio"
                aria-checked={values.provider == provider.id}
                $selected={values.provider == provider.id}
                onClick={() => set('provider', provider.id)}
              >
                {drainProviderIcons[provider.id]}
                <Text size="2" weight="strong">
                  {provider.label}
                </Text>
                <Text size="1" color="gray600">
                  {provider.description}
                </Text>
              </ProviderCard>
            ))}
          </ProviderGrid>
          <Spacer size={16} />
        </>
      ) : null}

      <Input
        label="Name"
        size="2"
        placeholder={`e.g. ${drainProviderLabels[values.provider]} (prod)`}
        value={values.name}
        error={!!errors.name}
        onChange={event => set('name', event.target.value)}
      />
      <FieldError error={errors.name} />

      <Spacer size={14} />

      <ProviderFields values={values} errors={errors} drain={drain} set={set} />

      <Spacer size={16} />

      <SectionLabel>
        <Text size="2" weight="medium">
          Requests
        </Text>
        <Text size="1" color="gray600">
          Only matching requests are sent. Leave empty to send every request.
        </Text>
      </SectionLabel>
      <Spacer size={8} />
      <GatewayFilterBar
        value={values.filter}
        onChange={filter => set('filter', filter)}
        fields={drainFilterFields}
        size="2"
      />

      {access.canReadLogs ? (
        <>
          <Spacer size={14} />
          <Checkbox
            label="Include Prompts and Responses"
            description="Sends stored message content with each log, where content logging kept it."
            checked={values.includeContent}
            onCheckedChange={checked => set('includeContent', checked)}
          />
        </>
      ) : null}

      <Spacer size={16} />

      <create.RenderError />
      <update.RenderError />

      <Dialog.Actions>
        <Button type="button" variant="outline" size="2" disabled={saving} onClick={close}>
          Cancel
        </Button>
        <Button type="submit" size="2" loading={saving}>
          {drain ? 'Save' : 'Add Drain'}
        </Button>
      </Dialog.Actions>
    </form>
  );
};

export let showDrainDialog = (opts: { instanceId: string; drain?: GatewayLogDrain }) => {
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={680}>
      <DrainForm instanceId={opts.instanceId} drain={opts.drain ?? null} close={close} />
    </Dialog.Wrapper>
  ));
};
