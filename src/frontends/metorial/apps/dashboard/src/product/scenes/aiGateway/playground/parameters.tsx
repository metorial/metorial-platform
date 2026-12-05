import { useAiGatewayModel } from '@metorial/state';
import { Button, Flex, Input, OptionToggle, Slider, Text } from '@metorial/ui';
import React from 'react';
import { formatTokens } from '../common/format';
import type { PlaygroundParams } from './request';

let allReasoningEfforts = ['minimal', 'low', 'medium', 'high'];

let defaultTemperature = 1;

export type ModelCapabilities = {
  supportsTemperature: boolean;
  reasoningEfforts: string[] | null;
  acceptsImages: boolean;
  maxOutputTokens: number | null;
};

let titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export let useModelCapabilities = (
  instanceId: string | null | undefined,
  slug: string | null,
  isVirtual: boolean
): ModelCapabilities => {
  let model = useAiGatewayModel(instanceId, slug && !isVirtual ? slug : null);
  let data = model.data;

  if (!data) {
    return {
      supportsTemperature: true,
      reasoningEfforts: allReasoningEfforts,
      acceptsImages: isVirtual || !slug || !!model.error,
      maxOutputTokens: null
    };
  }

  return {
    supportsTemperature: data.capabilities.temperature,
    reasoningEfforts: data.capabilities.reasoning?.effort?.length
      ? data.capabilities.reasoning.effort
      : null,
    acceptsImages: data.modalities.input.includes('image'),
    maxOutputTokens: data.maxOutputTokens
  };
};

export let summarizeParams = (params: PlaygroundParams, capabilities: ModelCapabilities) => {
  let parts = [
    capabilities.supportsTemperature && params.temperature !== null
      ? `Temp ${params.temperature}`
      : null,
    capabilities.reasoningEfforts && params.reasoningEffort
      ? `${titleCase(params.reasoningEffort)} effort`
      : null,
    params.maxOutputTokens ? `${formatTokens(params.maxOutputTokens)} max` : null
  ].filter(Boolean);

  return parts.length ? parts.join(' · ') : 'Model defaults';
};

export let ParameterFields = ({
  value,
  onChange,
  capabilities,
  disabled
}: {
  value: PlaygroundParams;
  onChange: (value: PlaygroundParams) => void;
  capabilities: ModelCapabilities;
  disabled?: boolean;
}) => {
  let set = (patch: Partial<PlaygroundParams>) => onChange({ ...value, ...patch });

  return (
    <Flex direction="column" gap={12}>
      {capabilities.supportsTemperature && (
        <div>
          <Slider
            label="Temperature"
            min={0}
            max={2}
            step={0.1}
            value={value.temperature ?? defaultTemperature}
            disabled={disabled}
            onChange={temperature => set({ temperature })}
          />
          <Flex justify="space-between" align="center" gap={8}>
            <Text size="1" color="gray600">
              {value.temperature === null ? 'Model default' : 'Custom'}
            </Text>
            {value.temperature !== null && (
              <Button
                type="button"
                size="1"
                variant="ghost"
                disabled={disabled}
                onClick={() => set({ temperature: null })}
              >
                Reset
              </Button>
            )}
          </Flex>
        </div>
      )}

      {capabilities.reasoningEfforts && (
        <OptionToggle
          label="Reasoning Effort"
          size="1"
          fullWidth
          itemMinWidth={0}
          value={value.reasoningEffort ?? 'default'}
          disabled={disabled}
          onChange={effort => set({ reasoningEffort: effort == 'default' ? null : effort })}
          items={[
            { id: 'default', label: 'Default' },
            ...capabilities.reasoningEfforts.map(effort => ({
              id: effort,
              label: titleCase(effort)
            }))
          ]}
        />
      )}

      <Input
        label="Max Output Tokens"
        type="number"
        size="2"
        min={1}
        max={capabilities.maxOutputTokens ?? undefined}
        placeholder={
          capabilities.maxOutputTokens
            ? `Model default (up to ${capabilities.maxOutputTokens.toLocaleString()})`
            : 'Model default'
        }
        value={value.maxOutputTokens ?? ''}
        disabled={disabled}
        onChange={event => {
          let parsed = Number.parseInt(event.target.value, 10);
          set({ maxOutputTokens: Number.isFinite(parsed) && parsed > 0 ? parsed : null });
        }}
      />
    </Flex>
  );
};
