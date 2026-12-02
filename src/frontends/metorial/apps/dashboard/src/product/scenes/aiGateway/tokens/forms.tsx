import type { DashboardInstanceAiGatewayTokensCreateOutput } from '@metorial/dashboard-sdk';
import { useForm } from '@metorial/data-hooks';
import { useAiGatewayConfig, useCreateAiGatewayToken } from '@metorial/state';
import {
  Button,
  DatePicker,
  Dialog,
  Error as FieldError,
  Input,
  MultiSelect,
  Select,
  showModal,
  Spacer
} from '@metorial/ui';
import { useDebounced } from '@metorial/use-debounced';
import { useState } from 'react';
import styled from 'styled-components';
import {
  filterGatewayOptions,
  useGatewayModelOptions,
  useGatewayVirtualModelOptions
} from '../common/entityOptions';
import { showTokenSecret } from '../common/tokenSecret';
import {
  isModelPattern,
  maxAllowedModels,
  normalizeAllowedModels,
  type TokenExpiryPreset,
  tokenExpiryPresets
} from './lib';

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

export let showCreateTokenDialog = (opts: {
  instanceId: string;
  onCreated?: (token: DashboardInstanceAiGatewayTokensCreateOutput) => void;
}) =>
  showModal(({ dialogProps, close }) => {
    let config = useAiGatewayConfig(opts.instanceId);
    let createToken = useCreateAiGatewayToken();

    let form = useForm({
      initialValues: {
        name: '',
        expiresAt: undefined as Date | undefined
      },
      onSubmit: async values => {
        let [token] = await createToken.mutate({
          instanceId: opts.instanceId,
          name: values.name.trim(),
          expiresAt: values.expiresAt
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
          expiresAt: yup.date().optional().min(new Date(), 'Expiry must be in the future')
        }) as any
    });

    return (
      <Dialog.Wrapper {...dialogProps}>
        <Dialog.Title>Create Gateway Token</Dialog.Title>
        <Dialog.Description>
          Use the token as the API key in any OpenAI- or Anthropic-compatible SDK.
        </Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          <Input
            label="Name"
            placeholder="e.g. Support Bot (prod)"
            autoFocus
            {...form.getFieldProps('name')}
          />
          <form.RenderError field="name" />

          <Spacer height={15} />

          <DatePicker
            label="Expires At"
            placeholder="Never"
            type="single"
            value={form.values.expiresAt}
            onChange={value => form.setFieldValue('expiresAt', value)}
            minDate={new Date()}
            resettable
          />
          <form.RenderError field="expiresAt" />

          <Spacer height={15} />

          <Dialog.Actions>
            <Button
              size="1"
              variant="soft"
              type="button"
              disabled={createToken.isLoading}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              size="1"
              type="submit"
              loading={createToken.isLoading}
              success={createToken.isSuccess}
            >
              Create
            </Button>
          </Dialog.Actions>
          <createToken.RenderError />
        </form>
      </Dialog.Wrapper>
    );
  });
