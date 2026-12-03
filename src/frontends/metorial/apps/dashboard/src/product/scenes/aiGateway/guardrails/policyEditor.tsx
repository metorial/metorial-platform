import {
  Badge,
  Button,
  Checkbox,
  Error,
  getControlSize,
  OptionToggle,
  Switch,
  Text,
  theme
} from '@metorial/ui';
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiCheckLine,
  RiCloseLine
} from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import {
  guardrailActionColors,
  guardrailActionDescriptions,
  guardrailActionLabels,
  guardrailChecks,
  secretFormats
} from './labels';
import {
  addBlockedTerms,
  checkActions,
  type GuardrailCheckAction,
  type GuardrailCheckId,
  type GuardrailPolicyDraft,
  isCheckDifferent,
  maxBlockedTerms,
  maxTermLength,
  minTermLength,
  piiTypes
} from './policy';

let columns = 'minmax(0, 1fr) auto 140px';

export type GuardrailOverrideState = {
  overridden: Record<GuardrailCheckId, boolean>;
  enforced: Record<GuardrailCheckId, boolean>;
  includeInherited: boolean;
};

export type GuardrailOverrides = {
  value: GuardrailOverrideState;
  onChange: (value: GuardrailOverrideState) => void;
};

export let actionDotColors: Record<GuardrailCheckAction, string> = {
  off: theme.colors.gray550,
  flag: theme.colors.orange900,
  redact: theme.colors.blue900,
  block: theme.colors.red900
};

let Wrapper = styled.div<{ $bordered: boolean }>`
  display: flex;
  flex-direction: column;
  border: ${p => (p.$bordered ? `1px solid ${theme.colors.gray400}` : 'none')};
  border-radius: 10px;
  overflow: hidden;
  container-type: inline-size;
`;

let Dot = styled.span<{ $color: string }>`
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: ${p => p.$color};
`;

let Head = styled.div`
  display: grid;
  grid-template-columns: ${columns};
  gap: 24px;
  padding: 8px 16px;
  background: ${theme.colors.gray100};
  border-bottom: 1px solid ${theme.colors.gray300};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${theme.colors.gray650};

  @container (max-width: 720px) {
    display: none;
  }
`;

let Row = styled.div`
  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let RowMain = styled.div`
  display: grid;
  grid-template-columns: ${columns};
  gap: 24px;
  align-items: center;
  padding: 14px 16px;

  @container (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
`;

let CheckInfo = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
`;

let CheckText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
`;

let ToggleButton = styled.span`
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  height: ${getControlSize('1').height};
`;

let TitleLine = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: ${getControlSize('1').height};
`;

let ToggleSpacer = styled.span`
  flex-shrink: 0;
  width: ${getControlSize('1').height};
`;

let Details = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 16px 16px 50px;

  @container (max-width: 720px) {
    padding-left: 16px;
  }
`;

let DetailHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

let Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

let CheckSlot = styled.span<{ $on: boolean }>`
  display: inline-flex;
  align-items: center;
  overflow: hidden;
  width: ${p => (p.$on ? '14px' : '0')};
  margin-right: ${p => (p.$on ? '6px' : '0')};
  opacity: ${p => (p.$on ? 1 : 0)};
  transition:
    width 0.2s ease,
    margin-right 0.2s ease,
    opacity 0.2s ease;

  svg {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

let TypeChip = styled.button<{ $on: boolean }>`
  display: inline-flex;
  align-items: center;
  height: ${getControlSize('1').height};
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid ${p => (p.$on ? theme.colors.gray900 : theme.colors.gray450)};
  background: ${p => (p.$on ? theme.colors.gray900 : theme.colors.background)};
  color: ${p => (p.$on ? theme.colors.gray100 : theme.colors.gray700)};
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  &:focus-visible {
    outline: 2px solid ${theme.colors.blue900};
    outline-offset: 2px;
  }
`;

let StaticChip = styled.span`
  padding: 3px 8px;
  border-radius: 6px;
  background: ${theme.colors.gray200};
  font-size: 12px;
  color: ${theme.colors.gray800};
`;

let TermsLabel = styled.label`
  font-size: 14px;
  font-weight: 500;
  color: ${theme.colors.gray900};
`;

let TermsField = styled.div<{ $disabled?: boolean }>`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 6px;
  border: 1px solid ${theme.colors.gray450};
  border-radius: ${getControlSize('3').borderRadius};
  background: ${p => (p.$disabled ? theme.colors.gray100 : theme.colors.background)};

  &:focus-within {
    border-color: ${theme.colors.gray700};
  }
`;

let TermChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 2px 2px 8px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 6px;
  background: ${theme.colors.gray200};
  font-size: 13px;
`;

let TermRemove = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: ${theme.colors.gray700};
  cursor: pointer;

  &:hover {
    background: ${theme.colors.gray350};
  }

  svg {
    width: 12px;
    height: 12px;
  }
`;

let TermInput = styled.input`
  flex: 1 1 220px;
  min-width: 0;
  padding: 6px 4px;
  border: none;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 13px;
`;

let toggleItems = (id: GuardrailCheckId) =>
  (['off', 'flag', 'redact', 'block'] as GuardrailCheckAction[]).map(action => {
    let allowed = checkActions[id].includes(action);

    return {
      id: action,
      label: guardrailActionLabels[action],
      iconLeft: <Dot $color={actionDotColors[action]} />,
      disabled: !allowed,
      tooltip: allowed
        ? guardrailActionDescriptions[action]
        : 'Custom terms can be flagged or blocked, not redacted.'
    };
  });

let ActionBadge = ({ action }: { action: GuardrailCheckAction }) =>
  action == 'off' ? (
    <Badge color="gray" size="1">
      Off
    </Badge>
  ) : (
    <Badge color={guardrailActionColors[action]} size="1">
      {guardrailActionLabels[action]}
    </Badge>
  );

let PiiTypes = ({
  value,
  disabled,
  onChange
}: {
  value: GuardrailPolicyDraft['pii']['types'];
  disabled?: boolean;
  onChange: (types: GuardrailPolicyDraft['pii']['types']) => void;
}) => (
  <>
    {!value.length && (
      <Text size="1" color="red900">
        Pick at least one type
      </Text>
    )}
    <Chips>
      {piiTypes.map(type => {
        let on = value.includes(type.id);

        return (
          <TypeChip
            key={type.id}
            type="button"
            $on={on}
            aria-pressed={on}
            disabled={disabled}
            onClick={() =>
              onChange(on ? value.filter(item => item != type.id) : [...value, type.id])
            }
          >
            <CheckSlot $on={on}>
              <RiCheckLine aria-hidden />
            </CheckSlot>
            {type.label}
          </TypeChip>
        );
      })}
    </Chips>
  </>
);

let SecretFormats = () => (
  <>
    <Text size="2" weight="medium">
      Recognized Formats
    </Text>
    <Chips>
      {secretFormats.map(format => (
        <StaticChip key={format}>{format}</StaticChip>
      ))}
    </Chips>
  </>
);

export let CustomTerms = ({
  value,
  disabled,
  onChange
}: {
  value: string[];
  disabled?: boolean;
  onChange: (terms: string[]) => void;
}) => {
  let [draft, setDraft] = useState('');
  let [rejected, setRejected] = useState<string[]>([]);

  let add = (input: string) => {
    let result = addBlockedTerms(value, input);
    setRejected(result.rejected);
    if (result.terms.length != value.length) onChange(result.terms);
    setDraft('');
  };

  return (
    <>
      <DetailHeader>
        <TermsLabel htmlFor="guardrail-term-input">Terms</TermsLabel>
        <Text size="1" color={value.length > maxBlockedTerms ? 'red900' : 'gray600'}>
          {value.length} of {maxBlockedTerms} · whole words, any case
        </Text>
      </DetailHeader>

      <TermsField $disabled={disabled}>
        {value.map(term => (
          <TermChip key={term}>
            {term}
            {!disabled && (
              <TermRemove
                type="button"
                aria-label={`Remove ${term}`}
                title={`Remove ${term}`}
                onClick={() => onChange(value.filter(item => item != term))}
              >
                <RiCloseLine aria-hidden />
              </TermRemove>
            )}
          </TermChip>
        ))}
        {!disabled && (
          <TermInput
            id="guardrail-term-input"
            value={draft}
            placeholder={
              value.length ? 'Add another term' : 'Add a term and press Enter, or paste a list'
            }
            onChange={event => {
              let next = event.target.value;
              if (next.includes(',')) add(next);
              else setDraft(next);
            }}
            onPaste={event => {
              let text = event.clipboardData.getData('text');
              if (!/[\n,]/.test(text)) return;

              event.preventDefault();
              add(draft + text);
            }}
            onKeyDown={event => {
              if (event.key == 'Enter') {
                event.preventDefault();
                add(draft);
              }
              if (event.key == 'Backspace' && !draft && value.length) {
                onChange(value.slice(0, -1));
              }
            }}
            onBlur={() => draft.trim() && add(draft)}
          />
        )}
      </TermsField>

      {rejected.length > 0 && (
        <Error size={12}>
          Terms need {minTermLength}–{maxTermLength} characters. Not added:{' '}
          {rejected.slice(0, 5).join(', ')}
          {rejected.length > 5 ? ` and ${rejected.length - 5} more` : ''}.
        </Error>
      )}
    </>
  );
};

let CheckRow = ({
  id,
  draft,
  compareTo,
  disabled,
  readOnly,
  open,
  onToggleOpen,
  onChange,
  details,
  inheritance
}: {
  id: GuardrailCheckId;
  draft: GuardrailPolicyDraft;
  compareTo?: GuardrailPolicyDraft;
  disabled?: boolean;
  readOnly?: boolean;
  open: boolean;
  onToggleOpen: () => void;
  onChange: (patch: { action?: GuardrailCheckAction; flagOutput?: boolean }) => void;
  details: React.ReactNode;
  inheritance?: { inherited: boolean; onChange: (inherited: boolean) => void };
}) => {
  let inherited = !!inheritance?.inherited && !!compareTo;
  let check = inherited ? compareTo![id] : draft[id];
  let off = check.action == 'off';
  let info = guardrailChecks[id];
  let changed = compareTo && !inheritance ? isCheckDifferent(draft, compareTo, id) : false;
  let showReadOnly = readOnly || inherited;

  let hint = inherited
    ? 'Inherited from the global guardrails.'
    : compareTo
      ? `Global: ${guardrailActionLabels[compareTo[id].action]}${
          compareTo[id].action != 'off' && compareTo[id].flagOutput
            ? ', responses flagged'
            : ''
        }`
      : info.description;

  return (
    <Row>
      <RowMain>
        <CheckInfo>
          {details ? (
            <ToggleButton>
              <Button
                type="button"
                variant="ghost"
                size="1"
                icon={open ? <RiArrowDownSLine /> : <RiArrowRightSLine />}
                aria-label={`${open ? 'Hide' : 'Show'} ${info.title} details`}
                title={`${open ? 'Hide' : 'Show'} details`}
                aria-expanded={open}
                onClick={onToggleOpen}
              />
            </ToggleButton>
          ) : (
            <ToggleSpacer />
          )}
          <CheckText>
            <TitleLine>
              <Text size="2" weight="strong">
                {info.title}
              </Text>
              {changed && (
                <Badge color="purple" size="1">
                  Differs
                </Badge>
              )}
              {inheritance && !readOnly && !disabled && (
                <Button
                  type="button"
                  size="1"
                  variant="ghost"
                  onClick={() => inheritance.onChange(!inherited)}
                >
                  {inherited ? 'Override' : 'Use Global'}
                </Button>
              )}
            </TitleLine>
            <Text size="1" color="gray600">
              {hint}
            </Text>
          </CheckText>
        </CheckInfo>

        {showReadOnly ? (
          <div>
            <ActionBadge action={check.action} />
          </div>
        ) : (
          <OptionToggle
            ariaLabel={`${info.title} on prompts`}
            size="2"
            items={toggleItems(id)}
            value={check.action}
            disabled={disabled}
            onChange={action => onChange({ action: action as GuardrailCheckAction })}
          />
        )}

        {showReadOnly ? (
          <Text size="2" color="gray600">
            {off ? '—' : check.flagOutput ? 'Flagged' : 'Not checked'}
          </Text>
        ) : (
          <Switch
            label="Flag responses"
            checked={!off && check.flagOutput}
            disabled={disabled || off}
            onCheckedChange={flagOutput => onChange({ flagOutput })}
          />
        )}
      </RowMain>

      {details && open && !inherited && <Details>{details}</Details>}
    </Row>
  );
};

export let GuardrailPolicyEditor = ({
  value,
  onChange,
  disabled,
  readOnly,
  compareTo,
  bordered = true,
  overrides
}: {
  value: GuardrailPolicyDraft;
  onChange?: (value: GuardrailPolicyDraft) => void;
  disabled?: boolean;
  readOnly?: boolean;
  compareTo?: GuardrailPolicyDraft;
  bordered?: boolean;
  overrides?: GuardrailOverrides;
}) => {
  let [open, setOpen] = useState<Record<GuardrailCheckId, boolean>>({
    pii: false,
    secrets: false,
    blockedTerms: value.blockedTerms.action != 'off'
  });

  let update =
    <K extends GuardrailCheckId>(key: K) =>
    (patch: Partial<GuardrailPolicyDraft[K]>) => {
      if (
        patch.action &&
        patch.action != 'off' &&
        value[key].action == 'off' &&
        key != 'secrets'
      ) {
        setOpen(current => ({ ...current, [key]: true }));
      }
      onChange?.({ ...value, [key]: { ...value[key], ...patch } });
    };

  let editable = !disabled && !readOnly;

  let rowProps = (id: GuardrailCheckId) => ({
    id,
    draft: value,
    compareTo,
    disabled,
    readOnly,
    open: open[id],
    onToggleOpen: () => setOpen(current => ({ ...current, [id]: !current[id] })),
    inheritance: overrides && {
      inherited: !overrides.value.overridden[id],
      onChange: (inherited: boolean) =>
        overrides.onChange({
          ...overrides.value,
          overridden: { ...overrides.value.overridden, [id]: !inherited }
        })
    }
  });

  let enforceSwitch = (id: GuardrailCheckId) =>
    overrides ? (
      <Switch
        label="Enforced: rulesets further down can't loosen this check"
        checked={overrides.value.enforced[id]}
        disabled={!editable}
        onCheckedChange={enforced =>
          overrides.onChange({
            ...overrides.value,
            enforced: { ...overrides.value.enforced, [id]: enforced }
          })
        }
      />
    ) : null;

  return (
    <Wrapper $bordered={bordered}>
      <Head>
        <span>Check</span>
        <span>On Prompts</span>
        <span>On Responses</span>
      </Head>

      <CheckRow
        {...rowProps('pii')}
        onChange={update('pii')}
        details={
          <>
            <PiiTypes
              value={value.pii.types}
              disabled={!editable}
              onChange={types => update('pii')({ types })}
            />
            {enforceSwitch('pii')}
          </>
        }
      />

      <CheckRow
        {...rowProps('secrets')}
        onChange={update('secrets')}
        details={
          <>
            <SecretFormats />
            {enforceSwitch('secrets')}
          </>
        }
      />

      <CheckRow
        {...rowProps('blockedTerms')}
        onChange={patch =>
          update('blockedTerms')(patch as Partial<GuardrailPolicyDraft['blockedTerms']>)
        }
        details={
          <>
            <CustomTerms
              value={value.blockedTerms.terms}
              disabled={!editable}
              onChange={terms => update('blockedTerms')({ terms })}
            />
            {overrides && (
              <Checkbox
                label="Also include the terms from the global guardrails"
                checked={overrides.value.includeInherited}
                disabled={!editable}
                onCheckedChange={includeInherited =>
                  overrides.onChange({
                    ...overrides.value,
                    includeInherited: !!includeInherited
                  })
                }
              />
            )}
            {enforceSwitch('blockedTerms')}
          </>
        }
      />
    </Wrapper>
  );
};
