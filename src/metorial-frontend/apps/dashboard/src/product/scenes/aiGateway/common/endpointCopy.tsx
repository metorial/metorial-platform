import { useAiGatewayConfig, useCurrentInstance } from '@metorial/state';
import { Callout, InlineCopy, Skeleton, theme } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';

export type GatewayEndpoints = {
  baseUrl: string;
  openAiBaseUrl: string;
  anthropicBaseUrl: string;
};

export type GatewayEndpointKind = 'openai' | 'anthropic';

export let gatewayRoutes = [
  { method: 'POST', path: '/v1/chat/completions', label: 'OpenAI Chat Completions' },
  { method: 'POST', path: '/v1/responses', label: 'OpenAI Responses' },
  { method: 'POST', path: '/v1/messages', label: 'Anthropic Messages' },
  { method: 'POST', path: '/v1/messages/count_tokens', label: 'Anthropic Token Counting' },
  { method: 'GET', path: '/v1/models', label: 'Model List' }
] as const;

export let getGatewayEndpoints = (
  inferenceUrl: string | null | undefined
): GatewayEndpoints | null => {
  if (!inferenceUrl) return null;

  let baseUrl = inferenceUrl.replace(/\/+$/, '');
  return { baseUrl, openAiBaseUrl: `${baseUrl}/v1`, anthropicBaseUrl: baseUrl };
};

export let useGatewayInferenceUrl = (inferenceUrl?: string | null) => {
  let instance = useCurrentInstance();
  let config = useAiGatewayConfig(inferenceUrl === undefined ? instance.data?.id : null);

  if (inferenceUrl !== undefined) return { inferenceUrl, isLoading: false };
  return {
    inferenceUrl: config.data?.inferenceUrl ?? null,
    isLoading: !config.data && !config.error
  };
};

let Field = styled.div<{ $fullWidth?: boolean }>`
  display: ${p => (p.$fullWidth ? 'flex' : 'inline-flex')};
  width: ${p => (p.$fullWidth ? '100%' : 'auto')};
  max-width: 100%;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 5px 6px 5px 10px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  background: ${theme.colors.background};
  color: ${theme.colors.gray900};
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 13px;
`;

let Value = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export let CopyField = ({
  value,
  fullWidth,
  tooltip = 'Copy'
}: {
  value: string;
  fullWidth?: boolean;
  tooltip?: string;
}) => (
  <Field $fullWidth={fullWidth}>
    <Value title={value}>{value}</Value>
    <InlineCopy value={value} tooltip={tooltip} />
  </Field>
);

export let GatewayNotExposedCallout = () => (
  <Callout color="gray">
    The gateway isn’t publicly exposed on this deployment, so there is no endpoint to call and
    the playground is unavailable.
  </Callout>
);

export let EndpointCopy = ({
  inferenceUrl,
  kind = 'openai',
  fullWidth
}: {
  inferenceUrl?: string | null;
  kind?: GatewayEndpointKind;
  fullWidth?: boolean;
}) => {
  let resolved = useGatewayInferenceUrl(inferenceUrl);
  let endpoints = getGatewayEndpoints(resolved.inferenceUrl);

  if (resolved.isLoading) {
    return (
      <Skeleton active borderRadius={8}>
        <Field $fullWidth={fullWidth}>
          <Value>https://gateway.metorial.com/v1</Value>
        </Field>
      </Skeleton>
    );
  }

  if (!endpoints) return <GatewayNotExposedCallout />;

  let value = kind == 'anthropic' ? endpoints.anthropicBaseUrl : endpoints.openAiBaseUrl;
  return <CopyField value={value} fullWidth={fullWidth} tooltip="Copy Endpoint" />;
};
