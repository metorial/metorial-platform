import {
  Badge,
  Checkbox,
  Error,
  Flex,
  Input,
  OptionToggle,
  Switch,
  Text,
  theme
} from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';
import {
  guardrailActionColors,
  guardrailActionDescriptions,
  guardrailActionLabels
} from './labels';
import {
  getBlockedTermsErrors,
  getBlockedTermsStats,
  type GuardrailInputAction,
  type GuardrailPolicyDraft,
  maxBlockedTerms,
  piiTypes
} from './policy';

let Cards = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

let Card = styled.div<{ $enabled: boolean }>`
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${p => (p.$enabled ? theme.colors.background : theme.colors.gray100)};
`;

let CardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
`;

let CardBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 14px 16px 16px;
  border-top: 1px solid ${theme.colors.gray300};
`;

let Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

let TypeGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 16px;

  @media (max-width: 640px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

let Counter = styled.div<{ $over: boolean }>`
  font-size: 12px;
  color: ${p => (p.$over ? theme.colors.red900 : theme.colors.gray600)};
`;

let allActions: GuardrailInputAction[] = ['block', 'redact', 'flag'];

let ActionBadge = ({ action }: { action: GuardrailInputAction }) => (
  <Badge color={guardrailActionColors[action]} size="1">
    {guardrailActionLabels[action]}
  </Badge>
);

let ActionField = ({
  value,
  actions,
  disabled,
  onChange
}: {
  value: GuardrailInputAction;
  actions: GuardrailInputAction[];
  disabled?: boolean;
  onChange: (value: GuardrailInputAction) => void;
}) => (
  <Field>
    <Text size="2" weight="strong">
      On Prompts
    </Text>
    <div>
      <OptionToggle
        ariaLabel="Action on prompts"
        size="2"
        items={actions.map(id => ({ id, label: guardrailActionLabels[id] }))}
        value={value}
        disabled={disabled}
        onChange={next => onChange(next as GuardrailInputAction)}
      />
    </div>
    <Text size="1" color="gray600">
      {guardrailActionDescriptions[value]}
    </Text>
  </Field>
);

let OutputField = ({
  checked,
  disabled,
  onChange
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <Checkbox
    label="Flag Responses"
    description="Also check model responses and record matches on the log. Responses are never changed."
    checked={checked}
    disabled={disabled}
    onCheckedChange={onChange}
  />
);

let CheckCard = ({
  title,
  description,
  enabled,
  action,
  disabled,
  onEnabledChange,
  children
}: {
  title: string;
  description: string;
  enabled: boolean;
  action: GuardrailInputAction;
  disabled?: boolean;
  onEnabledChange: (enabled: boolean) => void;
  children: React.ReactNode;
}) => (
  <Card $enabled={enabled}>
    <CardHeader>
      <Switch
        label={title}
        description={description}
        checked={enabled}
        disabled={disabled}
        onCheckedChange={onEnabledChange}
      />
      {enabled ? <ActionBadge action={action} /> : null}
    </CardHeader>

    {enabled ? <CardBody>{children}</CardBody> : null}
  </Card>
);

let BlockedTermsField = ({
  value,
  disabled,
  onChange
}: {
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) => {
  let stats = getBlockedTermsStats(value);
  let errors = getBlockedTermsErrors(value);

  return (
    <Field>
      <Input
        as="textarea"
        label="Terms"
        description="One per line, matched case-insensitively as whole words. 2–100 characters each."
        minRows={5}
        maxRows={14}
        value={value}
        disabled={disabled}
        error={errors.length > 0 && stats.count > 0}
        onChange={event => onChange(event.target.value)}
      />

      <Flex justify="space-between" gap={12}>
        <div>
          {errors.map(error => (
            <Error key={error} size={12}>
              {error}
            </Error>
          ))}
        </div>
        <Counter $over={stats.count > maxBlockedTerms}>
          {stats.count} / {maxBlockedTerms} terms · {(stats.bytes / 1024).toFixed(1)} KB
        </Counter>
      </Flex>
    </Field>
  );
};

export let GuardrailPolicyEditor = ({
  value,
  onChange,
  disabled
}: {
  value: GuardrailPolicyDraft;
  onChange: (value: GuardrailPolicyDraft) => void;
  disabled?: boolean;
}) => {
  let update = <K extends keyof GuardrailPolicyDraft>(
    key: K,
    patch: Partial<GuardrailPolicyDraft[K]>
  ) => onChange({ ...value, [key]: { ...value[key], ...patch } });

  let togglePiiType = (type: (typeof piiTypes)[number]['id'], checked: boolean) =>
    update('pii', {
      types: checked
        ? [...new Set([...value.pii.types, type])]
        : value.pii.types.filter(item => item != type)
    });

  return (
    <Cards>
      <CheckCard
        title="Personal Data"
        description="Email addresses, phone numbers, credit cards, IBANs, US social security numbers and IP addresses."
        enabled={value.pii.enabled}
        action={value.pii.input}
        disabled={disabled}
        onEnabledChange={enabled => update('pii', { enabled })}
      >
        <ActionField
          value={value.pii.input}
          actions={allActions}
          disabled={disabled}
          onChange={input => update('pii', { input })}
        />

        <Field>
          <Text size="2" weight="strong">
            Types
          </Text>
          <Text size="1" color="gray600">
            {value.pii.types.length
              ? `${value.pii.types.length} of ${piiTypes.length} types are checked.`
              : 'None selected, so every type is checked.'}
          </Text>
          <TypeGrid>
            {piiTypes.map(type => (
              <Checkbox
                key={type.id}
                label={type.label}
                checked={value.pii.types.includes(type.id)}
                disabled={disabled}
                onCheckedChange={checked => togglePiiType(type.id, checked)}
              />
            ))}
          </TypeGrid>
        </Field>

        <OutputField
          checked={value.pii.flagOutput}
          disabled={disabled}
          onChange={flagOutput => update('pii', { flagOutput })}
        />
      </CheckCard>

      <CheckCard
        title="Secrets"
        description="API keys in known formats (AWS, GitHub, OpenAI, Anthropic, Stripe, Slack, Google, Metorial), private keys and JWTs."
        enabled={value.secrets.enabled}
        action={value.secrets.input}
        disabled={disabled}
        onEnabledChange={enabled => update('secrets', { enabled })}
      >
        <ActionField
          value={value.secrets.input}
          actions={allActions}
          disabled={disabled}
          onChange={input => update('secrets', { input })}
        />

        <OutputField
          checked={value.secrets.flagOutput}
          disabled={disabled}
          onChange={flagOutput => update('secrets', { flagOutput })}
        />
      </CheckCard>

      <CheckCard
        title="Blocked Terms"
        description="Words or phrases you never want sent to a model."
        enabled={value.blockedTerms.enabled}
        action={value.blockedTerms.input}
        disabled={disabled}
        onEnabledChange={enabled => update('blockedTerms', { enabled })}
      >
        <ActionField
          value={value.blockedTerms.input}
          actions={['block', 'flag']}
          disabled={disabled}
          onChange={input =>
            update('blockedTerms', { input: input == 'redact' ? 'block' : input })
          }
        />

        <BlockedTermsField
          value={value.blockedTerms.terms}
          disabled={disabled}
          onChange={terms => update('blockedTerms', { terms })}
        />

        <OutputField
          checked={value.blockedTerms.flagOutput}
          disabled={disabled}
          onChange={flagOutput => update('blockedTerms', { flagOutput })}
        />
      </CheckCard>
    </Cards>
  );
};
