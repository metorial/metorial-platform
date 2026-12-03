import { renderWithLoader, useForm } from '@metorial/data-hooks';
import { useAiGatewayConfig, useUpdateAiGatewayCustomRules } from '@metorial/state';
import { Callout, confirm, OptionToggle, Select, Switch, theme } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { SaveChangesButton } from './saveChangesButton';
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
  toGlobalRulesBody,
  toSettingsUpdateBody
} from './settingsForm';
import type { RulesetConfig } from '../rules/rulesetConfig';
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

let SettingsForm = ({
  instanceId,
  config,
  rules,
  canWrite,
  children
}: {
  instanceId: string;
  config: GatewayConfig;
  rules: RulesetConfig | null;
  canWrite: boolean;
  children?: React.ReactNode;
}) => {
  let update = useAiGatewayConfig(instanceId).useUpdateMutator();
  let updateRules = useUpdateAiGatewayCustomRules();
  let initialValues = configToSettingsValues(config, rules);

  let form = useForm<GatewaySettingsValues, {}>({
    initialValues,
    updateInitialValues: true,
    onSubmit: async values => {
      let body = toSettingsUpdateBody(initialValues, values);
      let rulesBody = toGlobalRulesBody(rules, initialValues, values);
      let save = async () => {
        if (Object.keys(body).length) await update.mutate(body);
        if (rulesBody) {
          await updateRules.mutate({ instanceId, scope: 'instance', config: rulesBody });
        }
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
          <SettingRow title="Use Models Billed via Metorial">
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
            description="If a provider fails, try the next candidate. Turn off to fail fast."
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

      <Box
        title="Privacy"
        description="Where prompts and responses may be sent. This is the global rule; rulesets can change it for specific groups, people or tokens."
      >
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
        description="Provider-side caching of long, repeated prompts. These are the global rules; rulesets can change them."
      >
        <SettingRows>
          <SettingRow
            title="Automatic Prompt Caching"
            description={<>Adds cache breakpoints to requests that don't set their own.</>}
          >
            <Switch
              label="Automatic prompt caching"
              hideLabel
              checked={values.promptCachingAuto}
              disabled={!canWrite}
              onCheckedChange={checked => set('promptCachingAuto', checked)}
            />
          </SettingRow>

          <SettingRow title="Cache Affinity">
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
          <SettingRow title="Request Log Retention">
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

          <SettingRow title="Log Full Prompts and Responses">
            <Switch
              label="Log prompts and responses"
              hideLabel
              checked={values.contentLogging}
              disabled={!canWrite}
              onCheckedChange={checked => set('contentLogging', checked)}
            />
          </SettingRow>

          {values.contentLogging ? (
            <SettingRow title="Content Retention">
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
        <SaveChangesButton
          dirty={form.dirty}
          saving={update.isLoading || updateRules.isLoading}
          saved={update.isSuccess || updateRules.isSuccess}
          onSave={() => void form.submitForm()}
          error={
            <>
              <update.RenderError />
              <updateRules.RenderError />
            </>
          }
        />
      ) : null}
    </>
  );
};

export let GatewaySettings = () => {
  let access = useGatewayAccess();

  return renderWithLoader({ config: access.config, globalRules: access.globalRules })(
    ({ config, globalRules }) => (
      <Stack>
        {!access.canWrite ? (
          <Callout color="gray">
            You can view these settings, but changing them needs write access to the AI
            gateway.
          </Callout>
        ) : null}

        <SettingsForm
          instanceId={access.instanceId!}
          config={config.data}
          rules={globalRules.data.items[0]?.config ?? null}
          canWrite={access.canWrite}
        />
      </Stack>
    )
  );
};
