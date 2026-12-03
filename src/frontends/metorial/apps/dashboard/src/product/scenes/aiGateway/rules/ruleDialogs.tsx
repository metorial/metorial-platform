import {
  useDeleteAiGatewayModelAccessRules,
  useUpdateAiGatewayModelAccessPolicy,
  useUpdateAiGatewayModelAccessRule,
  useUpdateAiGatewayRuleset
} from '@metorial/state';
import {
  Button,
  Checkbox,
  Dialog,
  Input,
  OptionToggle,
  Select,
  showModal,
  Spacer,
  Switch,
  Text,
  theme
} from '@metorial/ui';
import React, { useState } from 'react';
import styled from 'styled-components';
import { ttlItems } from '../caching/cacheStats';
import { guardrailActionLabels } from '../guardrails/labels';
import { checkActions, type GuardrailCheckAction, piiTypes } from '../guardrails/policy';
import { CustomTerms } from '../guardrails/policyEditor';
import type { ModelAccessEffect, ModelAccessRule } from '../modelAccess/lib';
import { TargetLabel } from '../modelAccess/target';
import {
  type ConfigRuleKind,
  type ConfigRuleValue,
  configRuleBody,
  configRuleLabels,
  configRuleValue
} from './ruleKinds';
import type { GatewayRuleset } from './rulesetConfig';

let Fields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

let TypeGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 12px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
`;

let EnforcedRow = styled.div`
  padding: 12px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
`;

let defaultValues: ConfigRuleValue = {
  pii: { enabled: true, input: 'redact', enforced: true },
  secrets: { enabled: true, input: 'block', enforced: true },
  blockedTerms: {
    enabled: true,
    input: 'block',
    terms: [],
    includeInherited: true,
    enforced: true
  },
  responseCache: { enabled: true, ttlSeconds: 3600, scope: 'token', enforced: true },
  promptCaching: { mode: 'auto', enforced: true },
  zdr: { required: true, enforced: true },
  contentLogging: { enabled: false, enforced: true }
};

let scopeItems = [
  { id: 'token', label: 'Separate per token' },
  { id: 'instance', label: 'Shared across tokens' }
];

let effectItems = [
  { id: 'block', label: 'Block' },
  { id: 'allow', label: 'Allow' }
];

let defaultItems = [
  { id: 'allow', label: 'Allow All' },
  { id: 'block', label: 'Allow Listed Only' }
];

let EnforcedSwitch = ({
  checked,
  onChange
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <EnforcedRow>
    <Switch
      label="Enforced"
      description="Token and person rulesets can't change this rule."
      checked={checked}
      onCheckedChange={onChange}
    />
  </EnforcedRow>
);

let DialogFooter = ({
  isNew,
  saving,
  removing,
  canSave,
  onRemove,
  onCancel
}: {
  isNew: boolean;
  saving: boolean;
  removing?: boolean;
  canSave: boolean;
  onRemove?: () => void;
  onCancel: () => void;
}) => (
  <Dialog.Actions>
    {!isNew && onRemove && (
      <Button
        type="button"
        size="2"
        variant="ghost"
        color="red"
        loading={removing}
        onClick={onRemove}
      >
        Remove Rule
      </Button>
    )}
    <div style={{ flex: 1 }} />
    <Button type="button" size="2" variant="outline" onClick={onCancel}>
      Cancel
    </Button>
    <Button type="submit" size="2" disabled={!canSave} loading={saving}>
      {isNew ? 'Add Rule' : 'Save'}
    </Button>
  </Dialog.Actions>
);

let guardrailActionItems = (kind: 'pii' | 'secrets' | 'blockedTerms') =>
  checkActions[kind].map(action => ({
    id: action,
    label: action == 'off' ? "Don't check" : guardrailActionLabels[action]
  }));

let GuardrailFields = ({
  kind,
  value,
  onChange
}: {
  kind: 'pii' | 'secrets' | 'blockedTerms';
  value: ConfigRuleValue['pii'] & ConfigRuleValue['blockedTerms'];
  onChange: (patch: Partial<ConfigRuleValue['pii'] & ConfigRuleValue['blockedTerms']>) => void;
}) => {
  let action: GuardrailCheckAction = value.enabled ? (value.input ?? 'flag') : 'off';
  let types = value.types?.length ? value.types : piiTypes.map(type => type.id);

  return (
    <>
      <Select
        label="On Prompts"
        items={guardrailActionItems(kind)}
        value={action}
        onChange={next =>
          onChange(
            next == 'off'
              ? { enabled: false, input: undefined, output: undefined }
              : { enabled: true, input: next as 'block' }
          )
        }
      />

      {value.enabled && (
        <Switch
          label="Also flag matches in responses"
          checked={value.output == 'flag'}
          onCheckedChange={checked => onChange({ output: checked ? 'flag' : undefined })}
        />
      )}

      {value.enabled && kind == 'pii' && (
        <TypeGrid>
          {piiTypes.map(type => (
            <Checkbox
              key={type.id}
              label={type.label}
              checked={types.includes(type.id)}
              onCheckedChange={checked =>
                onChange({
                  types: checked
                    ? [...types, type.id]
                    : types.filter(selected => selected != type.id)
                })
              }
            />
          ))}
        </TypeGrid>
      )}

      {value.enabled && kind == 'blockedTerms' && (
        <CustomTerms value={value.terms ?? []} onChange={terms => onChange({ terms })} />
      )}
    </>
  );
};

let canSaveConfigRule = (kind: ConfigRuleKind, value: any) => {
  if (kind == 'pii' && value.enabled) return (value.types?.length ?? 1) > 0;
  if (kind == 'blockedTerms' && value.enabled) return (value.terms?.length ?? 0) > 0;
  return true;
};

export let showConfigRuleDialog = (opts: {
  instanceId: string;
  ruleset: GatewayRuleset;
  kind: ConfigRuleKind;
}) =>
  showModal(({ dialogProps, close }) => {
    let { instanceId, ruleset, kind } = opts;
    let update = useUpdateAiGatewayRuleset();
    let remove = useUpdateAiGatewayRuleset();
    let existing = configRuleValue(ruleset.config, kind);
    let [value, setValue] = useState<any>(existing ?? defaultValues[kind]);
    let patch = (next: any) => setValue((current: any) => ({ ...current, ...next }));

    let save = async (next: ConfigRuleValue[typeof kind] | null, mutator: typeof update) => {
      let [res] = await mutator.mutate({
        instanceId,
        rulesetId: ruleset.id,
        config: configRuleBody(ruleset.config, kind, next)
      });
      if (res) close();
    };

    return (
      <Dialog.Wrapper {...dialogProps} width={520}>
        <Dialog.Title>
          {existing ? 'Edit' : 'Add'} {configRuleLabels[kind]} Rule
        </Dialog.Title>

        <form
          onSubmit={event => {
            event.preventDefault();
            void save(value, update);
          }}
        >
          <Fields>
            {(kind == 'pii' || kind == 'secrets' || kind == 'blockedTerms') && (
              <GuardrailFields kind={kind} value={value} onChange={patch} />
            )}

            {kind == 'responseCache' && (
              <>
                <Switch
                  label="Return cached responses for identical requests"
                  checked={value.enabled}
                  onCheckedChange={enabled => patch({ enabled })}
                />
                {value.enabled && (
                  <>
                    <Select
                      label="Keep For"
                      items={ttlItems(value.ttlSeconds ?? 3600)}
                      value={String(value.ttlSeconds ?? 3600)}
                      onChange={ttl => patch({ ttlSeconds: Number(ttl) })}
                    />
                    <Select
                      label="Cache"
                      items={scopeItems}
                      value={value.scope ?? 'token'}
                      onChange={scope => patch({ scope })}
                    />
                  </>
                )}
              </>
            )}

            {kind == 'promptCaching' && (
              <Switch
                label="Add provider cache breakpoints to requests that don't set their own"
                checked={value.mode == 'auto'}
                onCheckedChange={auto => patch({ mode: auto ? 'auto' : 'off' })}
              />
            )}

            {kind == 'zdr' && (
              <Switch
                label="Only route to providers with a zero data retention agreement"
                checked={value.required}
                onCheckedChange={required => patch({ required })}
              />
            )}

            {kind == 'contentLogging' && (
              <Switch
                label="Keep full prompts and responses on request logs"
                checked={value.enabled}
                onCheckedChange={enabled => patch({ enabled })}
              />
            )}

            {existing && (
              <EnforcedSwitch
                checked={!!value.enforced}
                onChange={enforced => patch({ enforced })}
              />
            )}
          </Fields>

          <Spacer size={16} />
          <update.RenderError />
          <remove.RenderError />

          <DialogFooter
            isNew={!existing}
            saving={update.isLoading}
            removing={remove.isLoading}
            canSave={canSaveConfigRule(kind, value)}
            onRemove={() => void save(null, remove)}
            onCancel={close}
          />
        </form>
      </Dialog.Wrapper>
    );
  });

export let showModelRuleDialog = (opts: { instanceId: string; rule: ModelAccessRule }) =>
  showModal(({ dialogProps, close }) => {
    let { instanceId, rule } = opts;
    let update = useUpdateAiGatewayModelAccessRule();
    let remove = useDeleteAiGatewayModelAccessRules();
    let [effect, setEffect] = useState<ModelAccessEffect>(rule.effect);
    let [note, setNote] = useState(rule.note ?? '');
    let [enforced, setEnforced] = useState(rule.enforced);

    return (
      <Dialog.Wrapper {...dialogProps} width={520}>
        <Dialog.Title>Edit Model Access Rule</Dialog.Title>

        <form
          onSubmit={async event => {
            event.preventDefault();
            let [res] = await update.mutate({
              instanceId,
              ruleId: rule.id,
              effect,
              enforced,
              note: note.trim() || null
            });
            if (res) close();
          }}
        >
          <Fields>
            <TargetLabel target={rule.target} />
            <OptionToggle
              label="Access"
              hideLabel
              fullWidth
              items={effectItems}
              value={effect}
              onChange={next => setEffect(next as ModelAccessEffect)}
            />
            <Input
              label="Note"
              placeholder="Why this rule exists"
              value={note}
              onChange={event => setNote(event.target.value)}
            />
            <EnforcedSwitch checked={enforced} onChange={setEnforced} />
          </Fields>

          <Spacer size={16} />
          <update.RenderError />
          <remove.RenderError />

          <DialogFooter
            isNew={false}
            saving={update.isLoading}
            removing={remove.isLoading}
            canSave
            onRemove={async () => {
              let [res] = await remove.mutate({ instanceId, ruleIds: [rule.id] });
              if (res) close();
            }}
            onCancel={close}
          />
        </form>
      </Dialog.Wrapper>
    );
  });

export let showModelDefaultDialog = (opts: {
  instanceId: string;
  rulesetId: string;
  field: 'modelDefault' | 'providerDefault';
  value: ModelAccessEffect | null;
}) =>
  showModal(({ dialogProps, close }) => {
    let { instanceId, rulesetId, field } = opts;
    let update = useUpdateAiGatewayModelAccessPolicy();
    let remove = useUpdateAiGatewayModelAccessPolicy();
    let [value, setValue] = useState<ModelAccessEffect>(opts.value ?? 'block');
    let noun = field == 'modelDefault' ? 'models' : 'providers';

    let save = async (next: ModelAccessEffect | null, mutator: typeof update) => {
      let [res] = await mutator.mutate({
        instanceId,
        scope: 'ruleset',
        rulesetId,
        [field]: next
      });
      if (res) close();
    };

    return (
      <Dialog.Wrapper {...dialogProps} width={480}>
        <Dialog.Title>
          {opts.value ? 'Edit' : 'Add'} Default for{' '}
          {field == 'modelDefault' ? 'Models' : 'Providers'}
        </Dialog.Title>

        <form
          onSubmit={event => {
            event.preventDefault();
            void save(value, update);
          }}
        >
          <Fields>
            <OptionToggle
              label="Default"
              hideLabel
              fullWidth
              items={defaultItems}
              value={value}
              onChange={next => setValue(next as ModelAccessEffect)}
            />
            <Text size="2" color="gray600">
              {value == 'block'
                ? `Only ${noun} with an allow rule can be used. Add allow rules first, or requests start failing right away.`
                : `Every ${noun.slice(0, -1)} is allowed unless a rule blocks it.`}
            </Text>
          </Fields>

          <Spacer size={16} />
          <update.RenderError />
          <remove.RenderError />

          <DialogFooter
            isNew={!opts.value}
            saving={update.isLoading}
            removing={remove.isLoading}
            canSave
            onRemove={() => void save(null, remove)}
            onCancel={close}
          />
        </form>
      </Dialog.Wrapper>
    );
  });
