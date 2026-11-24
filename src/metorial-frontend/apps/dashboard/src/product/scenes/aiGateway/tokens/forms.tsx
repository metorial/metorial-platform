import type { DashboardInstanceAiGatewayTokensCreateOutput } from '@metorial/dashboard-sdk';
import { useForm } from '@metorial/data-hooks';
import {
  useAiGatewayConfig,
  useAiGatewayToken,
  useCreateAiGatewayToken,
  useCreateConsumer
} from '@metorial/state';
import {
  Button,
  DatePicker,
  Dialog,
  Error as FieldError,
  Input,
  InputDescription,
  InputLabel,
  KeyValueInput,
  type KeyValueEntry,
  keyValueEntriesToRecord,
  MultiSelect,
  OptionToggle,
  recordToKeyValueEntries,
  Select,
  showModal,
  Spacer
} from '@metorial/ui';
import { useDebounced } from '@metorial/use-debounced';
import React, { useState } from 'react';
import styled from 'styled-components';
import {
  filterGatewayOptions,
  useGatewayModelOptions,
  useGatewayVirtualModelOptions
} from '../common/entityOptions';
import type { GatewayLimit } from '../common/format';
import {
  isLimitDraftsValid,
  type LimitDraft,
  LimitsEditor,
  limitsToDrafts,
  toLimitsBody
} from '../common/limitsEditor';
import { ConsumerPicker } from '../common/pickers';
import { showTokenSecret } from '../common/tokenSecret';
import {
  getMetadataError,
  isModelPattern,
  maxAllowedModels,
  normalizeAllowedModels,
  resolveTokenExpiry,
  type TokenExpiryPreset,
  tokenExpiryPresets
} from './lib';
import type { GatewayToken } from './shared';

type ConsumerMode = 'none' | 'existing' | 'new';

let consumerModes = [
  { id: 'none', label: 'None' },
  { id: 'existing', label: 'Existing' },
  { id: 'new', label: 'New Consumer' }
];

let Grid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  align-items: start;
`;

let Field = styled.div`
  display: flex;
  flex-direction: column;
`;

export let AllowedModelsField = ({
  instanceId,
  value,
  onChange,
  disabled
}: {
  instanceId: string;
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
}) => {
  let [search, setSearch] = useState('');
  let debouncedSearch = useDebounced(search, 300);
  let models = useGatewayModelOptions(instanceId, { search: debouncedSearch });
  let virtualModels = useGatewayVirtualModelOptions(instanceId, { value: 'slug' });

  let typed = search.trim();
  let matchingVirtualModels = filterGatewayOptions(virtualModels.items, { search });
  let known = [...matchingVirtualModels, ...models.items].some(item => item.id == typed);

  let items = [
    ...(typed && !known && !value.includes(typed)
      ? [
          {
            id: typed,
            label: typed,
            description: isModelPattern(typed) ? 'Add pattern' : 'Add model slug'
          }
        ]
      : []),
    ...matchingVirtualModels.map(item => ({
      id: item.id,
      label: item.id,
      description: `Virtual model · ${item.label}`
    })),
    ...models.items.map(item => ({ id: item.id, label: item.id, description: item.label }))
  ];

  return (
    <MultiSelect
      label="Models"
      description="Leave empty to allow every model. Patterns like anthropic/* allow a whole lab."
      placeholder="All models"
      searchable
      searchPlaceholder="Search models or type a pattern"
      onSearchChange={setSearch}
      isLoading={models.isLoading || virtualModels.isLoading}
      empty={search ? 'No matching models.' : 'No models available.'}
      items={items}
      value={value}
      disabled={disabled}
      error={value.length > maxAllowedModels ? `At most ${maxAllowedModels} models.` : false}
      onChange={next => onChange(normalizeAllowedModels(next))}
    />
  );
};

export let ExpiryField = ({
  preset,
  date,
  onChange
}: {
  preset: TokenExpiryPreset;
  date: Date | null;
  onChange: (value: { preset: TokenExpiryPreset; date: Date | null }) => void;
}) => (
  <Field>
    <Select
      label="Expires"
      items={tokenExpiryPresets.map(item => ({ id: item.id, label: item.label }))}
      value={preset}
      onChange={value => onChange({ preset: value as TokenExpiryPreset, date })}
    />

    {preset == 'custom' && (
      <>
        <Spacer size={8} />
        <DatePicker
          type="single"
          label="Expiry Date"
          hideLabel
          placeholder="Pick a date"
          value={date ?? undefined}
          minDate={new Date()}
          onChange={value => onChange({ preset, date: value })}
        />
        {!date && (
          <FieldError style={{ marginTop: 6 }} size={12}>
            Pick a date.
          </FieldError>
        )}
      </>
    )}
  </Field>
);

let LimitsField = ({
  value,
  onChange,
  usage,
  description
}: {
  value: LimitDraft[];
  onChange: (value: LimitDraft[]) => void;
  usage?: GatewayLimit[];
  description: string;
}) => (
  <Field>
    <InputLabel>Limits</InputLabel>
    <InputDescription>{description}</InputDescription>
    <LimitsEditor
      value={value}
      onChange={onChange}
      usage={usage}
      emptyMessage="No token limits. Instance limits still apply."
    />
  </Field>
);

export let showCreateTokenDialog = (opts: {
  instanceId: string;
  onCreated?: (token: DashboardInstanceAiGatewayTokensCreateOutput) => void;
}) =>
  showModal(({ dialogProps, close }) => {
    let config = useAiGatewayConfig(opts.instanceId);
    let createToken = useCreateAiGatewayToken();
    let createConsumer = useCreateConsumer();
    let [limits, setLimits] = useState<LimitDraft[]>([]);

    let form = useForm({
      initialValues: {
        name: '',
        consumerMode: 'none' as ConsumerMode,
        consumerId: '',
        consumerName: '',
        consumerEmail: '',
        allowedModels: [] as string[],
        expiryPreset: 'never' as TokenExpiryPreset,
        expiryDate: null as Date | null
      },
      onSubmit: async values => {
        let expiresAt = resolveTokenExpiry(values.expiryPreset, values.expiryDate);
        if (expiresAt === undefined || !isLimitDraftsValid(limits)) return;

        let consumerId = values.consumerMode == 'existing' ? values.consumerId : undefined;

        if (values.consumerMode == 'new') {
          let [consumer] = await createConsumer.mutate({
            instanceId: opts.instanceId,
            name: values.consumerName.trim(),
            email: values.consumerEmail.trim()
          });
          if (!consumer) return;

          consumerId = consumer.id;
          form.setFieldValue('consumerMode', 'existing');
          form.setFieldValue('consumerId', consumer.id);
        }

        let [token] = await createToken.mutate({
          instanceId: opts.instanceId,
          name: values.name.trim(),
          consumerId: consumerId || undefined,
          allowedModels: values.allowedModels.length ? values.allowedModels : undefined,
          limits: limits.length ? toLimitsBody(limits) : undefined,
          expiresAt: expiresAt ?? undefined
        });
        if (!token) return;

        close();

        if (!token.secret) return opts.onCreated?.(token);

        showTokenSecret({
          secret: token.secret,
          tokenName: token.name,
          inferenceUrl: config.data?.inferenceUrl,
          onClose: () => opts.onCreated?.(token)
        });
      },
      schema: yup =>
        yup.object({
          name: yup.string().trim().required('Name is required').max(200),
          consumerMode: yup.string(),
          consumerId: yup
            .string()
            .when('consumerMode', ([mode], schema) =>
              mode == 'existing' ? schema.required('Pick a consumer') : schema
            ),
          consumerName: yup
            .string()
            .when('consumerMode', ([mode], schema) =>
              mode == 'new' ? schema.trim().required('Name is required') : schema
            ),
          consumerEmail: yup
            .string()
            .when('consumerMode', ([mode], schema) =>
              mode == 'new'
                ? schema.trim().email('Enter a valid email').required('Email is required')
                : schema
            )
        }) as any
    });

    let isSaving = createToken.isLoading || createConsumer.isLoading;

    return (
      <Dialog.Wrapper {...dialogProps} width={640}>
        <Dialog.Title>Create Token</Dialog.Title>
        <Dialog.Description>
          Use the token as the API key in any OpenAI- or Anthropic-compatible SDK. Models,
          limits and expiry can be changed later.
        </Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          <Input
            label="Name"
            placeholder="e.g. Support Bot (prod)"
            required
            autoFocus
            {...form.getFieldProps('name')}
          />
          <form.RenderError field="name" />

          <Spacer size={16} />

          <OptionToggle
            label="Consumer"
            description="Attributes usage to a consumer and applies its shared limits. Can't be changed after creation."
            items={consumerModes}
            value={form.values.consumerMode}
            onChange={mode => form.setFieldValue('consumerMode', mode)}
            size="2"
          />

          {form.values.consumerMode == 'existing' && (
            <>
              <Spacer size={10} />
              <ConsumerPicker
                instanceId={opts.instanceId}
                hideLabel
                value={form.values.consumerId || null}
                onChange={value => form.setFieldValue('consumerId', value ?? '')}
              />
              <form.RenderError field="consumerId" />
            </>
          )}

          {form.values.consumerMode == 'new' && (
            <>
              <Spacer size={10} />
              <Grid>
                <div>
                  <Input
                    label="Consumer Name"
                    placeholder="Acme Inc."
                    {...form.getFieldProps('consumerName')}
                  />
                  <form.RenderError field="consumerName" />
                </div>
                <div>
                  <Input
                    label="Consumer Email"
                    type="email"
                    placeholder="team@acme.com"
                    {...form.getFieldProps('consumerEmail')}
                  />
                  <form.RenderError field="consumerEmail" />
                </div>
              </Grid>
            </>
          )}

          <Spacer size={16} />

          <AllowedModelsField
            instanceId={opts.instanceId}
            value={form.values.allowedModels}
            onChange={value => form.setFieldValue('allowedModels', value)}
          />

          <Spacer size={16} />

          <LimitsField
            value={limits}
            onChange={setLimits}
            description="Requests over an enforced limit are rejected with 429. Monitor limits only count."
          />

          <Spacer size={16} />

          <ExpiryField
            preset={form.values.expiryPreset}
            date={form.values.expiryDate}
            onChange={({ preset, date }) => {
              form.setFieldValue('expiryPreset', preset);
              form.setFieldValue('expiryDate', date);
            }}
          />

          <Spacer size={16} />

          <createConsumer.RenderError />
          <createToken.RenderError />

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
            <Button type="submit" size="2" loading={isSaving} success={createToken.isSuccess}>
              Create Token
            </Button>
          </Dialog.Actions>
        </form>
      </Dialog.Wrapper>
    );
  });

export let showEditTokenDialog = (opts: { instanceId: string; token: GatewayToken }) =>
  showModal(({ dialogProps, close }) => {
    let token = useAiGatewayToken(opts.instanceId, opts.token.id);
    let update = token.useUpdateMutator();
    let current = token.data ?? opts.token;

    let [limits, setLimits] = useState<LimitDraft[]>(() => limitsToDrafts(current.limits));
    let [metadata, setMetadata] = useState<KeyValueEntry[]>(() =>
      recordToKeyValueEntries(current.metadata)
    );
    let metadataError = getMetadataError(metadata);

    let form = useForm({
      initialValues: {
        name: current.name,
        allowedModels: current.allowedModels,
        expiryPreset: (current.expiresAt ? 'custom' : 'never') as TokenExpiryPreset,
        expiryDate: current.expiresAt ? new Date(current.expiresAt) : null
      },
      onSubmit: async values => {
        let expiresAt = resolveTokenExpiry(values.expiryPreset, values.expiryDate);
        if (expiresAt === undefined || metadataError || !isLimitDraftsValid(limits)) return;

        let [res] = await update.mutate({
          name: values.name.trim(),
          allowedModels: values.allowedModels,
          limits: toLimitsBody(limits),
          metadata: keyValueEntriesToRecord(metadata),
          expiresAt
        });
        if (res) close();
      },
      schema: yup =>
        yup.object({
          name: yup.string().trim().required('Name is required').max(200)
        }) as any
    });

    return (
      <Dialog.Wrapper {...dialogProps} width={680}>
        <Dialog.Title>Edit {current.name}</Dialog.Title>
        <Dialog.Description>
          Changes apply to the next request made with this token.
        </Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          <Input label="Name" required {...form.getFieldProps('name')} />
          <form.RenderError field="name" />

          <Spacer size={16} />

          <AllowedModelsField
            instanceId={opts.instanceId}
            value={form.values.allowedModels}
            onChange={value => form.setFieldValue('allowedModels', value)}
          />

          <Spacer size={16} />

          <LimitsField
            value={limits}
            onChange={setLimits}
            usage={current.limits}
            description="Rejected with 429 once an enforced limit is reached. Removing a spend limit also deletes its spend alerts."
          />

          <Spacer size={16} />

          <KeyValueInput
            label="Metadata"
            description="Virtual model rules can read these values as token.metadata.*."
            keyPlaceholder="team"
            valuePlaceholder="support"
            addLabel="Add Value"
            value={metadata}
            onChange={setMetadata}
            error={metadataError ?? undefined}
          />

          <Spacer size={16} />

          <ExpiryField
            preset={form.values.expiryPreset}
            date={form.values.expiryDate}
            onChange={({ preset, date }) => {
              form.setFieldValue('expiryPreset', preset);
              form.setFieldValue('expiryDate', date);
            }}
          />

          <Spacer size={16} />

          <update.RenderError />

          <Dialog.Actions>
            <Button
              type="button"
              variant="outline"
              size="2"
              disabled={update.isLoading}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="2"
              loading={update.isLoading}
              success={update.isSuccess}
            >
              Save
            </Button>
          </Dialog.Actions>
        </form>
      </Dialog.Wrapper>
    );
  });
