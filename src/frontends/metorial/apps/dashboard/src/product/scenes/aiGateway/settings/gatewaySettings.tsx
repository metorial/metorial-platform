import { renderWithLoader, useForm } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { useAiGatewayConfig } from '@metorial/state';
import {
  Attributes,
  Button,
  Callout,
  confirm,
  Flex,
  OptionToggle,
  Select,
  Switch,
  Text,
  theme
} from '@metorial/ui';
import { Box, Table } from '@metorial/ui-product';
import { RiArrowRightLine, RiCodeSSlashLine } from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { gatewayMetadataHeader, showGatewayQuickstart } from '../common/codeTabs';
import { EndpointCopy, gatewayRoutes, useGatewayInferenceUrl } from '../common/endpointCopy';
import { GatewayStatusBadge } from '../common/statusBadge';
import { ControlWidth, SettingRow, SettingRows } from './settingRow';
import {
  configToSettingsValues,
  contentRetentionOptions,
  formatDays,
  type GatewayConfig,
  type GatewaySettingsValues,
  getLoweredRetentions,
  logRetentionOptions,
  type PromptCachingAffinity,
  retentionItems,
  toSettingsUpdateBody
} from './settingsForm';
import { UnsavedChangesBar } from './unsavedChangesBar';
import { ZdrImpactCallout } from './zdrImpactCallout';

let routeOperations: Record<string, string> = {
  '/v1/chat/completions': 'Generate, stream',
  '/v1/responses': 'Generate, stream',
  '/v1/messages': 'Generate, stream',
  '/v1/messages/count_tokens': 'Count tokens',
  '/v1/models': 'List'
};

let routeCompatibility: Record<string, string> = {
  '/v1/chat/completions': 'OpenAI Chat Completions',
  '/v1/responses': 'OpenAI Responses',
  '/v1/messages': 'Anthropic Messages',
  '/v1/messages/count_tokens': 'Anthropic',
  '/v1/models': 'OpenAI, Anthropic'
};

let affinityItems: { id: PromptCachingAffinity; label: string }[] = [
  { id: 'instance', label: 'Instance' },
  { id: 'token', label: 'Per Token' },
  { id: 'off', label: 'Off' }
];

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

let Mono = styled.code`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray900};
`;

let Footnote = styled.div`
  margin-top: 12px;
  font-size: 13px;
  line-height: 1.5;
  color: ${theme.colors.gray600};
`;

let LinkRow = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  color: inherit;
  text-decoration: none;

  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }

  &:first-child {
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
  }

  svg {
    flex-shrink: 0;
    color: ${theme.colors.gray600};
  }
`;

let StatusBox = ({ config }: { config: GatewayConfig }) => (
  <Attributes
    title="Status"
    itemWidth="220px"
    attributes={[
      {
        label: 'Gateway',
        content: config.disabled ? (
          <GatewayStatusBadge status="disabled" />
        ) : (
          <GatewayStatusBadge status="active" />
        )
      },
      {
        label: 'Metorial Billing',
        content: config.billingRestriction ? (
          <GatewayStatusBadge status="paused_by_error" label="Paused" />
        ) : (
          <GatewayStatusBadge status="active" />
        )
      },
      ...(config.disabled
        ? [
            {
              label: 'Disabled',
              content: (
                <Text size="2">
                  {formatRelativeTime(config.disabled.since)}
                  {config.disabled.reason ? ` · ${config.disabled.reason}` : ''}
                </Text>
              )
            }
          ]
        : []),
      ...(config.billingRestriction
        ? [
            {
              label: 'Billing Paused',
              content: (
                <Text size="2">
                  {formatRelativeTime(config.billingRestriction.since)}
                  {config.billingRestriction.reason
                    ? ` · ${config.billingRestriction.reason}`
                    : ''}
                </Text>
              )
            }
          ]
        : []),
      { label: 'Last Changed', content: formatRelativeTime(config.updatedAt) }
    ]}
  />
);

let EndpointBox = ({ inferenceUrl }: { inferenceUrl: string | null }) => {
  let resolved = useGatewayInferenceUrl(inferenceUrl);

  return (
    <Box
      title="Endpoint"
      description="Point any OpenAI- or Anthropic-compatible SDK at this URL and use a gateway token as the API key."
      rightActions={
        resolved.inferenceUrl ? (
          <Button
            type="button"
            size="2"
            variant="outline"
            iconLeft={<RiCodeSSlashLine />}
            onClick={() => showGatewayQuickstart({ inferenceUrl })}
          >
            View Quickstart
          </Button>
        ) : undefined
      }
    >
      <EndpointCopy inferenceUrl={inferenceUrl} fullWidth />

      {resolved.inferenceUrl ? (
        <>
          <div style={{ marginTop: 14 }}>
            <Table
              headers={['Route', 'Compatible With', 'Operations']}
              data={gatewayRoutes.map(route => [
                <Mono key="route">
                  {route.method} {route.path}
                </Mono>,
                routeCompatibility[route.path] ?? route.label,
                routeOperations[route.path] ?? '—'
              ])}
            />
          </div>

          <Footnote>
            Pass request metadata in the <Mono>{gatewayMetadataHeader}</Mono> header (JSON, up
            to 20 string values). Responses include <Mono>x-metorial-model</Mono>,{' '}
            <Mono>x-metorial-provider</Mono> and <Mono>x-metorial-request-id</Mono>.
          </Footnote>
        </>
      ) : null}
    </Box>
  );
};

let MoreSettingsBox = ({ config }: { config: GatewayConfig }) => {
  let access = useGatewayAccess();
  let { organization, project, instance } = useInstanceContext();

  let rows = [
    access.caching && {
      href: Paths.instance.aiGateway.caching(organization, project, instance),
      title: 'Caching',
      description: 'Serve repeated requests from cache.',
      status: config.settings.caching.enabled
    },
    access.guardrails && {
      href: Paths.instance.aiGateway.guardrails(organization, project, instance),
      title: 'Guardrails',
      description: 'Check prompts and responses for personal data, secrets and blocked terms.',
      status: !!config.settings.guardrails
    },
    access.exportsOrDrains && {
      href: Paths.instance.aiGateway.exports(organization, project, instance),
      title: 'Exports & Drains',
      description: 'Download logs and usage, or stream logs to your own tools.',
      status: null
    }
  ].filter(row => !!row);

  if (!rows.length) return null;

  return (
    <Box title="More Settings">
      <div>
        {rows.map(row => (
          <LinkRow key={row.title} to={row.href}>
            <Flex direction="column" gap={4}>
              <Text size="2" weight="strong">
                {row.title}
              </Text>
              <Text size="2" color="gray600">
                {row.description}
              </Text>
            </Flex>

            <Flex align="center" gap={10}>
              {row.status !== null ? <GatewayStatusBadge status={row.status} /> : null}
              <RiArrowRightLine size={16} />
            </Flex>
          </LinkRow>
        ))}
      </div>
    </Box>
  );
};

let SettingsForm = ({
  instanceId,
  config,
  canWrite,
  children
}: {
  instanceId: string;
  config: GatewayConfig;
  canWrite: boolean;
  children?: React.ReactNode;
}) => {
  let update = useAiGatewayConfig(instanceId).useUpdateMutator();
  let initialValues = configToSettingsValues(config);

  let form = useForm<GatewaySettingsValues, {}>({
    initialValues,
    updateInitialValues: true,
    onSubmit: async values => {
      let body = toSettingsUpdateBody(initialValues, values);
      let save = async () => {
        await update.mutate(body);
      };

      let lowered = getLoweredRetentions(initialValues, values);
      if (!lowered.length) return save();

      confirm({
        title: 'Lower Retention',
        description: `${lowered
          .map(item => `${item.label} older than ${formatDays(item.to)}`)
          .join(' and ')} will be deleted. This can't be undone.`,
        confirmText: 'Lower Retention',
        onConfirm: () => void save()
      });
    }
  });

  let values = form.values;
  let set = <K extends keyof GatewaySettingsValues>(key: K, value: GatewaySettingsValues[K]) =>
    form.setFieldValue(key, value);

  let enablingZdr = values.zeroDataRetention && !initialValues.zeroDataRetention;

  return (
    <>
      <Box title="Routing" description="How requests find a provider.">
        <SettingRows>
          <SettingRow
            title="Use Models Billed via Metorial"
            description="Call any catalog model without your own keys, and fall back to Metorial when your connections fail. Billed on your Metorial invoice at list price."
          >
            <Switch
              label="Use models billed via Metorial"
              hideLabel
              checked={values.metorialModels}
              disabled={!canWrite}
              onCheckedChange={checked => set('metorialModels', checked)}
            />
          </SettingRow>

          <SettingRow
            title="Fallbacks"
            description="If a provider fails with a retryable error (rate limit, overload, timeout), try the next candidate. Turn off to fail fast."
          >
            <Switch
              label="Fallbacks"
              hideLabel
              checked={values.fallbacks}
              disabled={!canWrite}
              onCheckedChange={checked => set('fallbacks', checked)}
            />
          </SettingRow>
        </SettingRows>
      </Box>

      <Box title="Privacy" description="Where prompts and responses may be sent.">
        <SettingRows>
          <SettingRow
            title="Require Zero Data Retention"
            description="Only route to providers and connections with a zero data retention agreement. Models without one are skipped. Turning this on also turns response caching off."
          >
            <Switch
              label="Require zero data retention"
              hideLabel
              checked={values.zeroDataRetention}
              disabled={!canWrite}
              onCheckedChange={checked => set('zeroDataRetention', checked)}
            />
          </SettingRow>
        </SettingRows>

        {enablingZdr ? (
          <div style={{ marginTop: 14 }}>
            <ZdrImpactCallout instanceId={instanceId} />
          </div>
        ) : null}
      </Box>

      <Box
        title="Prompt Caching"
        description="Provider-side caching of long, repeated prompts."
      >
        <SettingRows>
          <SettingRow
            title="Automatic Prompt Caching"
            description={
              <>
                Adds cache breakpoints to requests that don't set their own. Anthropic charges
                1.25× input for cache writes and 0.1× for reads, so this pays off for
                multi-turn and agent traffic and costs extra for one-shot prompts. Requests can
                override it with <Mono>x-metorial-prompt-cache: auto | off</Mono>.
              </>
            }
          >
            <Switch
              label="Automatic prompt caching"
              hideLabel
              checked={values.promptCachingAuto}
              disabled={!canWrite}
              onCheckedChange={checked => set('promptCachingAuto', checked)}
            />
          </SettingRow>

          <SettingRow
            title="Affinity"
            description="Keeps a conversation on the same provider account so its prompt cache stays warm. Off spreads load evenly instead."
          >
            <OptionToggle
              ariaLabel="Prompt cache affinity"
              size="2"
              items={affinityItems}
              value={values.promptCachingAffinity}
              disabled={!canWrite}
              onChange={value => set('promptCachingAffinity', value as PromptCachingAffinity)}
            />
          </SettingRow>
        </SettingRows>
      </Box>

      <Box title="Logging" description="What is stored about each request, and for how long.">
        <SettingRows>
          <SettingRow
            title="Request Log Retention"
            description="How long metadata, routing, usage and cost are kept for each request."
          >
            <ControlWidth>
              <Select
                label="Request log retention"
                hideLabel
                size="2"
                value={String(values.logRetentionDays)}
                disabled={!canWrite}
                items={retentionItems(logRetentionOptions, initialValues.logRetentionDays)}
                onChange={value => set('logRetentionDays', Number(value))}
              />
            </ControlWidth>
          </SettingRow>

          <SettingRow
            title="Log Prompts and Responses"
            description="Store message content so you can inspect requests and replay virtual models. Off by default for privacy."
          >
            <Switch
              label="Log prompts and responses"
              hideLabel
              checked={values.contentLogging}
              disabled={!canWrite}
              onCheckedChange={checked => set('contentLogging', checked)}
            />
          </SettingRow>

          {values.contentLogging ? (
            <SettingRow
              title="Content Retention"
              description="Content is deleted after this, even if the request log is kept longer."
            >
              <ControlWidth>
                <Select
                  label="Content retention"
                  hideLabel
                  size="2"
                  value={String(values.contentRetentionDays)}
                  disabled={!canWrite}
                  items={retentionItems(
                    contentRetentionOptions,
                    initialValues.contentRetentionDays
                  )}
                  onChange={value => set('contentRetentionDays', Number(value))}
                />
              </ControlWidth>
            </SettingRow>
          ) : null}
        </SettingRows>
      </Box>

      {children}

      {canWrite ? (
        <UnsavedChangesBar
          dirty={form.dirty}
          saving={update.isLoading}
          saved={update.isSuccess}
          onDiscard={() => form.resetForm({ values: initialValues })}
          onSave={() => void form.submitForm()}
          error={<update.RenderError />}
        />
      ) : null}
    </>
  );
};

export let GatewaySettings = () => {
  let access = useGatewayAccess();

  return renderWithLoader({ config: access.config })(({ config }) => (
    <Stack>
      {!access.canWrite ? (
        <Callout color="gray">
          You can view these settings, but changing them needs write access to the AI gateway.
        </Callout>
      ) : null}

      <StatusBox config={config.data} />
      <EndpointBox inferenceUrl={config.data.inferenceUrl} />
      <SettingsForm
        instanceId={access.instanceId!}
        config={config.data}
        canWrite={access.canWrite}
      >
        <MoreSettingsBox config={config.data} />
      </SettingsForm>
    </Stack>
  ));
};
