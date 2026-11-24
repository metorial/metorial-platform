import { CodeEditor } from '@metorial/code-editor';
import { useAiGatewayModel, useCurrentInstance } from '@metorial/state';
import {
  Button,
  Callout,
  confirm,
  Input,
  NumberInput,
  Select,
  Switch,
  Tooltip
} from '@metorial/ui';
import {
  RiAddLine,
  RiArrowDownLine,
  RiArrowRightSLine,
  RiArrowUpLine,
  RiCloseLine,
  RiDeleteBinLine
} from '@remixicon/react';
import React, { useEffect, useState } from 'react';
import { formatContext, formatPricePerMillion } from '../../common/format';
import { LabLogo } from '../../common/logos';
import { labSlugFromModel } from '../../common/modelChip';
import { ConnectionPicker, ModelPicker } from '../../common/pickers';
import {
  appendCondition,
  conditionSnippets,
  decisionDefaults,
  type DecisionModel,
  decisionModels,
  type DefinitionIssue,
  definitionLimits,
  type DraftDefinition,
  graphNodeIds,
  nodeIdForIssuePath,
  type OverridesInput,
  type ReasoningEffort,
  reasoningEfforts,
  readsSignals,
  replaceModelEverywhere,
  type SignalInput,
  type SignalType,
  signalTypes,
  stickinessDefaults,
  type TargetInput,
  targetShare,
  toDefinitionInput,
  toRuleId,
  toSignalName
} from '../definition';
import type { DraftUpdater } from '../draft';
import { rulesUsingModel } from '../graph';
import { isModelAvailable } from './nodes';
import {
  FieldHint,
  FieldLabel,
  Inspector,
  InspectorActions,
  InspectorBody,
  InspectorEyebrow,
  InspectorHead,
  InspectorTitle,
  KeyValues,
  Mono,
  Note,
  RefButton,
  Row,
  SectionTitle,
  Share,
  Snippet,
  Snippets,
  Stack,
  SubCard,
  SubCardHead,
  TargetRow
} from './styles';

export type InspectorProps = {
  definition: DraftDefinition;
  update: (updater: DraftUpdater) => void;
  selection: string;
  onSelect: (id: string | null) => void;
  slug: string;
  issues: DefinitionIssue[];
  readOnly: boolean;
};

type SectionProps = Omit<InspectorProps, 'selection'>;

let decisionModelLabels: Record<DecisionModel, string> = {
  'clef-flash': 'Clef Flash (fastest)',
  clef: 'Clef',
  jev: 'Jev (most accurate)'
};

let signalTypeLabels: Record<SignalType, string> = {
  choice: 'Choice',
  boolean: 'Yes or No',
  score: 'Score'
};

let defaultSignal = (type: SignalType, instructions = ''): SignalInput => {
  if (type == 'choice') {
    return {
      type,
      instructions,
      options: { simple: 'A short, simple request', complex: 'A complex, multi-step request' }
    };
  }

  if (type == 'score') return { type, instructions, levels: ['low', 'medium', 'high'] };

  return { type, instructions };
};

let uniqueName = (taken: string[], base: string) => {
  if (!taken.includes(base)) return base;
  for (let index = 2; ; index++) {
    if (!taken.includes(`${base}_${index}`)) return `${base}_${index}`;
  }
};

let renameKey = <T,>(record: Record<string, T>, from: string, to: string) =>
  Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key == from ? to : key, value])
  );

let BlurInput = ({
  value,
  onCommit,
  normalize,
  ...props
}: {
  value: string;
  onCommit: (value: string) => void;
  normalize?: (value: string) => string;
  label: string;
  hideLabel?: boolean;
  placeholder?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
}) => {
  let [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  return (
    <Input
      {...props}
      size="2"
      value={text}
      onChange={event =>
        setText(normalize ? normalize(event.target.value) : event.target.value)
      }
      onBlur={() => {
        if (text && text != value) onCommit(text);
        else setText(value);
      }}
    />
  );
};

let IconButton = ({
  label,
  icon,
  onClick,
  disabled
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) => (
  <Button
    variant="ghost"
    size="2"
    icon={icon}
    aria-label={label}
    title={label}
    onClick={onClick}
    disabled={disabled}
  />
);

let IssueList = ({
  definition,
  issues,
  nodeId
}: {
  definition: DraftDefinition;
  issues: DefinitionIssue[];
  nodeId: string;
}) => {
  let own = issues.filter(issue => nodeIdForIssuePath(definition, issue.path) == nodeId);
  if (!own.length) return null;

  return (
    <Callout color="red">
      <Stack $gap={4}>
        {own.map((issue, index) => (
          <div key={index}>{issue.message}</div>
        ))}
      </Stack>
    </Callout>
  );
};

let TargetsEditor = ({
  models,
  readOnly,
  onChange
}: {
  models: TargetInput[];
  readOnly: boolean;
  onChange: (models: TargetInput[]) => void;
}) => {
  let set = (index: number, patch: Partial<TargetInput>) =>
    onChange(models.map((target, i) => (i == index ? { ...target, ...patch } : target)));

  return (
    <div>
      <FieldLabel>
        Route To
        <FieldHint>
          {models.length > 1 ? 'Split by weight' : 'Add a model to split traffic'}
        </FieldHint>
      </FieldLabel>
      <Stack $gap={6}>
        {models.map((target, index) => (
          <TargetRow key={index}>
            <ModelPicker
              hideLabel
              label="Model"
              size="2"
              includeVirtualModels={false}
              value={target.model || null}
              onChange={value => set(index, { model: value ?? '' })}
              disabled={readOnly}
            />
            <NumberInput
              hideLabel
              label="Weight"
              size="2"
              value={target.weight ?? 1}
              min={definitionLimits.weight.min}
              max={definitionLimits.weight.max}
              step={1}
              onChange={value => set(index, { weight: value ?? undefined })}
              disabled={readOnly || models.length < 2}
            />
            <Share>{models.length > 1 ? `${targetShare(models, index)}%` : ''}</Share>
            <IconButton
              label="Remove Model"
              icon={<RiCloseLine />}
              onClick={() => onChange(models.filter((_, i) => i != index))}
              disabled={readOnly || models.length < 2}
            />
          </TargetRow>
        ))}
      </Stack>
      {!readOnly && models.length < definitionLimits.targetsPerRule && (
        <div style={{ marginTop: 8 }}>
          <Button
            size="2"
            variant="outline"
            iconLeft={<RiAddLine />}
            onClick={() => onChange([...models, { model: '' }])}
          >
            Add Model
          </Button>
        </div>
      )}
    </div>
  );
};

let OverridesEditor = ({
  overrides,
  readOnly,
  onChange
}: {
  overrides: OverridesInput | undefined;
  readOnly: boolean;
  onChange: (overrides: OverridesInput | undefined) => void;
}) => {
  let set = (patch: Partial<OverridesInput>) => {
    let next = { ...overrides, ...patch };
    for (let key of Object.keys(next) as (keyof OverridesInput)[]) {
      if (next[key] === undefined) delete next[key];
    }
    onChange(Object.keys(next).length ? next : undefined);
  };

  return (
    <>
      <SectionTitle>Overrides</SectionTitle>
      <Select
        label="Reasoning Effort"
        size="2"
        value={overrides?.reasoningEffort ?? 'unset'}
        items={[
          { id: 'unset', label: 'Keep From Request' },
          ...reasoningEfforts.map(effort => ({
            id: effort,
            label: effort[0].toUpperCase() + effort.slice(1)
          }))
        ]}
        onChange={value =>
          set({
            reasoningEffort: value == 'unset' ? undefined : (value as ReasoningEffort)
          })
        }
        disabled={readOnly}
      />
      <Row>
        <NumberInput
          label="Max Output Tokens"
          size="2"
          placeholder="From request"
          value={overrides?.maxOutputTokens ?? null}
          min={1}
          step={256}
          onChange={value => set({ maxOutputTokens: value ?? undefined })}
          disabled={readOnly}
        />
        <NumberInput
          label="Temperature"
          size="2"
          placeholder="From request"
          value={overrides?.temperature ?? null}
          min={definitionLimits.temperature.min}
          max={definitionLimits.temperature.max}
          step={0.1}
          onChange={value => set({ temperature: value ?? undefined })}
          disabled={readOnly}
        />
      </Row>
    </>
  );
};

let RequestSection = ({ definition, update, onSelect, slug, readOnly }: SectionProps) => {
  let stickiness = definition.stickiness;

  return (
    <>
      <Note>
        Every request that sets <Mono>model: "{slug}"</Mono> enters here, then runs through the
        rules from top to bottom.
      </Note>
      <Switch
        label="Sticky Routing"
        description="Keep a session on the model it was first routed to."
        checked={!!stickiness}
        onCheckedChange={checked =>
          update(draft => {
            draft.stickiness = checked ? { ...stickinessDefaults } : undefined;
          })
        }
        disabled={readOnly}
      />
      {stickiness && (
        <Row>
          <BlurInput
            label="Session Metadata Key"
            value={stickiness.metadataKey}
            onCommit={value =>
              update(draft => {
                if (draft.stickiness) draft.stickiness.metadataKey = value.trim();
              })
            }
            disabled={readOnly}
          />
          <NumberInput
            label="Remember For"
            size="2"
            unit="min"
            value={Math.round((stickiness.ttlSeconds ?? stickinessDefaults.ttlSeconds) / 60)}
            min={definitionLimits.ttlSeconds.min / 60}
            max={definitionLimits.ttlSeconds.max / 60}
            onChange={value =>
              update(draft => {
                if (draft.stickiness) {
                  draft.stickiness.ttlSeconds = value === null ? undefined : value * 60;
                }
              })
            }
            disabled={readOnly}
          />
        </Row>
      )}
      {!definition.decision && !readOnly && (
        <>
          <SectionTitle>Decision Model</SectionTitle>
          <Note>
            A decision model reads the conversation and answers signals that your rules can
            branch on, like how hard a request is.
          </Note>
          <div>
            <Button
              size="2"
              variant="outline"
              iconLeft={<RiAddLine />}
              onClick={() => {
                update(draft => {
                  draft.decision = { model: 'clef-flash' };
                });
                onSelect(graphNodeIds.decision);
              }}
            >
              Add Decision Model
            </Button>
          </div>
        </>
      )}
    </>
  );
};

let SignalEditor = ({
  name,
  signal,
  names,
  readOnly,
  onRename,
  onChange,
  onRemove
}: {
  name: string;
  signal: SignalInput;
  names: string[];
  readOnly: boolean;
  onRename: (name: string) => void;
  onChange: (signal: SignalInput) => void;
  onRemove: () => void;
}) => (
  <SubCard>
    <SubCardHead>
      <div style={{ flex: 1 }}>
        <BlurInput
          label="Signal Name"
          hideLabel
          placeholder="signal_name"
          value={name}
          normalize={toSignalName}
          onCommit={value => {
            if (!names.includes(value)) onRename(value);
          }}
          disabled={readOnly}
        />
      </div>
      <div style={{ width: 130 }}>
        <Select
          label="Type"
          hideLabel
          size="2"
          value={signal.type}
          items={signalTypes.map(type => ({ id: type, label: signalTypeLabels[type] }))}
          onChange={value => onChange(defaultSignal(value as SignalType, signal.instructions))}
          disabled={readOnly}
        />
      </div>
      <IconButton
        label="Remove Signal"
        icon={<RiDeleteBinLine />}
        onClick={onRemove}
        disabled={readOnly}
      />
    </SubCardHead>
    <Input
      label="Instructions"
      as="textarea"
      size="2"
      placeholder="What should the decision model look for?"
      value={signal.instructions}
      onChange={event => onChange({ ...signal, instructions: event.target.value })}
      disabled={readOnly}
    />
    {signal.type == 'choice' && (
      <Stack $gap={6}>
        <FieldLabel>Options</FieldLabel>
        {Object.entries(signal.options).map(([option, description], index, all) => (
          <TargetRow key={index} style={{ gridTemplateColumns: '110px minmax(0, 1fr) 30px' }}>
            <BlurInput
              label="Option"
              hideLabel
              value={option}
              normalize={toSignalName}
              onCommit={value => {
                if (value in signal.options) return;
                onChange({ ...signal, options: renameKey(signal.options, option, value) });
              }}
              disabled={readOnly}
            />
            <Input
              label="Description"
              hideLabel
              size="2"
              placeholder="Description"
              value={description}
              onChange={event =>
                onChange({
                  ...signal,
                  options: { ...signal.options, [option]: event.target.value }
                })
              }
              disabled={readOnly}
            />
            <IconButton
              label="Remove Option"
              icon={<RiCloseLine />}
              onClick={() =>
                onChange({
                  ...signal,
                  options: Object.fromEntries(all.filter(([key]) => key != option))
                })
              }
              disabled={readOnly || all.length <= definitionLimits.choiceOptions.min}
            />
          </TargetRow>
        ))}
        {!readOnly &&
          Object.keys(signal.options).length < definitionLimits.choiceOptions.max && (
            <div>
              <Button
                size="2"
                variant="outline"
                iconLeft={<RiAddLine />}
                onClick={() =>
                  onChange({
                    ...signal,
                    options: {
                      ...signal.options,
                      [uniqueName(Object.keys(signal.options), 'option')]: ''
                    }
                  })
                }
              >
                Add Option
              </Button>
            </div>
          )}
      </Stack>
    )}
    {signal.type == 'score' && (
      <Stack $gap={6}>
        <FieldLabel>
          Levels
          <FieldHint>Lowest first</FieldHint>
        </FieldLabel>
        {signal.levels.map((level, index) => (
          <TargetRow key={index} style={{ gridTemplateColumns: '24px minmax(0, 1fr) 30px' }}>
            <Share style={{ textAlign: 'left' }}>{index}</Share>
            <Input
              label="Level"
              hideLabel
              size="2"
              value={level}
              onChange={event =>
                onChange({
                  ...signal,
                  levels: signal.levels.map((item, i) =>
                    i == index ? event.target.value : item
                  )
                })
              }
              disabled={readOnly}
            />
            <IconButton
              label="Remove Level"
              icon={<RiCloseLine />}
              onClick={() =>
                onChange({ ...signal, levels: signal.levels.filter((_, i) => i != index) })
              }
              disabled={readOnly || signal.levels.length <= definitionLimits.scoreLevels.min}
            />
          </TargetRow>
        ))}
        {!readOnly && signal.levels.length < definitionLimits.scoreLevels.max && (
          <div>
            <Button
              size="2"
              variant="outline"
              iconLeft={<RiAddLine />}
              onClick={() => onChange({ ...signal, levels: [...signal.levels, ''] })}
            >
              Add Level
            </Button>
          </div>
        )}
      </Stack>
    )}
  </SubCard>
);

let DecisionSection = ({ definition, update, onSelect, readOnly }: SectionProps) => {
  let decision = definition.decision;
  if (!decision) return null;

  let context = decision.context ?? {};
  let signals = Object.entries(definition.signals ?? {});
  let names = signals.map(([name]) => name);

  let setDecision = (patch: Partial<typeof decision>) =>
    update(draft => {
      if (draft.decision) Object.assign(draft.decision, patch);
    });

  let setContext = (patch: Partial<NonNullable<typeof decision.context>>) =>
    update(draft => {
      if (draft.decision) draft.decision.context = { ...draft.decision.context, ...patch };
    });

  let setSignals = (next: Record<string, SignalInput>) =>
    update(draft => {
      draft.signals = next;
    });

  let removeDecision = () => {
    let apply = () => {
      update(draft => {
        draft.decision = undefined;
        draft.signals = undefined;
      });
      onSelect(graphNodeIds.request);
    };

    if (!readsSignals(toDefinitionInput(definition))) return apply();

    confirm({
      title: 'Remove Decision Model?',
      description:
        'Some rules read signals from the decision model. They will fail validation until you change their conditions.',
      confirmText: 'Remove Decision Model',
      onConfirm: apply
    });
  };

  return (
    <>
      <Note>
        Runs once per request, before the rules, and answers the signals below. Its cost is
        billed with the request.
      </Note>
      <Select
        label="Model"
        size="2"
        value={decision.model}
        items={decisionModels.map(model => ({ id: model, label: decisionModelLabels[model] }))}
        onChange={value => setDecision({ model: value as DecisionModel })}
        disabled={readOnly}
      />
      <ConnectionPicker
        label="Connection"
        size="2"
        includeMetorial
        value={decision.connectionId ?? 'metorial'}
        onChange={value =>
          setDecision({ connectionId: !value || value == 'metorial' ? undefined : value })
        }
        disabled={readOnly}
      />
      <Row>
        <NumberInput
          label="Timeout"
          size="2"
          unit="ms"
          value={decision.timeoutMs ?? decisionDefaults.timeoutMs}
          min={definitionLimits.timeoutMs.min}
          max={definitionLimits.timeoutMs.max}
          step={50}
          onChange={value => setDecision({ timeoutMs: value ?? undefined })}
          disabled={readOnly}
        />
        <Select
          label="On Error"
          size="2"
          value={decision.onError ?? decisionDefaults.onError}
          items={[
            { id: 'default', label: 'Use Default Models' },
            { id: 'fail', label: 'Fail the Request' }
          ]}
          onChange={value => setDecision({ onError: value as 'default' | 'fail' })}
          disabled={readOnly}
        />
      </Row>

      <SectionTitle>Context</SectionTitle>
      <Row>
        <NumberInput
          label="Prior Turns"
          size="2"
          value={context.priorTurns ?? decisionDefaults.priorTurns}
          min={definitionLimits.priorTurns.min}
          max={definitionLimits.priorTurns.max}
          onChange={value => setContext({ priorTurns: value ?? undefined })}
          disabled={readOnly}
        />
        <NumberInput
          label="Max Characters"
          size="2"
          value={context.maxChars ?? decisionDefaults.maxChars}
          min={definitionLimits.maxChars.min}
          max={definitionLimits.maxChars.max}
          step={500}
          onChange={value => setContext({ maxChars: value ?? undefined })}
          disabled={readOnly}
        />
      </Row>
      <Switch
        label="Include System Prompt"
        checked={context.includeSystem ?? decisionDefaults.includeSystem}
        onCheckedChange={checked => setContext({ includeSystem: checked })}
        disabled={readOnly}
      />
      <Switch
        label="Include Tool Names"
        checked={context.includeToolNames ?? decisionDefaults.includeToolNames}
        onCheckedChange={checked => setContext({ includeToolNames: checked })}
        disabled={readOnly}
      />

      <SectionTitle>
        Signals · {signals.length}/{definitionLimits.signals}
      </SectionTitle>
      {signals.length == 0 && (
        <Note>
          Add a signal, then reference it in a rule as <Mono>signals.name</Mono>.
        </Note>
      )}
      {signals.map(([name, signal], index) => (
        <SignalEditor
          key={index}
          name={name}
          signal={signal}
          names={names}
          readOnly={readOnly}
          onRename={next =>
            update(draft => {
              draft.signals = renameKey(draft.signals ?? {}, name, next);
              let pattern = new RegExp(`\\bsignals\\.${name}\\b`, 'g');
              for (let rule of draft.rules)
                rule.when = rule.when.replace(pattern, `signals.${next}`);
            })
          }
          onChange={next => setSignals({ ...definition.signals, [name]: next })}
          onRemove={() =>
            setSignals(Object.fromEntries(signals.filter(([key]) => key != name)))
          }
        />
      ))}
      {!readOnly && (
        <div>
          <Tooltip
            content={`Up to ${definitionLimits.signals} signals`}
            enabled={signals.length >= definitionLimits.signals}
          >
            <Button
              size="2"
              variant="outline"
              iconLeft={<RiAddLine />}
              disabled={signals.length >= definitionLimits.signals}
              onClick={() =>
                setSignals({
                  ...definition.signals,
                  [uniqueName(names, 'signal')]: defaultSignal('choice')
                })
              }
            >
              Add Signal
            </Button>
          </Tooltip>
        </div>
      )}

      {!readOnly && (
        <>
          <SectionTitle>Danger Zone</SectionTitle>
          <div>
            <Button size="2" variant="outline" color="red" onClick={removeDecision}>
              Remove Decision Model
            </Button>
          </div>
        </>
      )}
    </>
  );
};

let RuleSection = ({
  definition,
  update,
  readOnly,
  ruleKey
}: SectionProps & { ruleKey: string }) => {
  let index = definition.rules.findIndex(rule => rule._key == ruleKey);
  let rule = definition.rules[index];
  if (!rule) return null;

  let snippets = conditionSnippets(toDefinitionInput(definition));

  let setRule = (patch: Partial<typeof rule>) =>
    update(draft => {
      let target = draft.rules.find(item => item._key == ruleKey);
      if (target) Object.assign(target, patch);
    });

  return (
    <>
      <Input
        label="Description"
        size="2"
        placeholder="What this rule is for"
        value={rule.description ?? ''}
        onChange={event => setRule({ description: event.target.value || undefined })}
        disabled={readOnly}
      />
      <div>
        <FieldLabel>
          When
          <FieldHint>CEL expression</FieldHint>
        </FieldLabel>
        <CodeEditor
          height="84px"
          lang="javascript"
          value={rule.when}
          onChange={value => setRule({ when: value })}
          readOnly={readOnly}
        />
        {!readOnly && (
          <Snippets>
            {snippets.map(snippet => (
              <Snippet
                key={snippet.expression}
                type="button"
                title={snippet.expression}
                onClick={() =>
                  setRule({ when: appendCondition(rule.when, snippet.expression) })
                }
              >
                + {snippet.label}
              </Snippet>
            ))}
          </Snippets>
        )}
      </div>
      <TargetsEditor
        models={rule.models}
        readOnly={readOnly}
        onChange={models => setRule({ models })}
      />
      <OverridesEditor
        overrides={rule.overrides}
        readOnly={readOnly}
        onChange={overrides => setRule({ overrides })}
      />
      <SectionTitle>Advanced</SectionTitle>
      <Input
        label="Rule ID"
        size="2"
        description="Shown on requests and usage as the matched rule."
        value={rule.id}
        onChange={event => setRule({ id: toRuleId(event.target.value) })}
        onBlur={() => setRule({ id: rule.id.replace(/-+$/, '') })}
        disabled={readOnly}
        style={{ fontFamily: 'monospace' }}
      />
    </>
  );
};

let FallbackSection = ({ definition, update, readOnly }: SectionProps) => (
  <>
    <Note>
      Requests that match no rule go here. When the decision model fails and On Error is set to
      Use Default Models, they go here too.
    </Note>
    <TargetsEditor
      models={definition.default.models}
      readOnly={readOnly}
      onChange={models =>
        update(draft => {
          draft.default.models = models;
        })
      }
    />
    <OverridesEditor
      overrides={definition.default.overrides}
      readOnly={readOnly}
      onChange={overrides =>
        update(draft => {
          draft.default.overrides = overrides;
        })
      }
    />
  </>
);

let ModelDetails = ({
  definition,
  update,
  onSelect,
  readOnly,
  modelSlug
}: SectionProps & { modelSlug: string }) => {
  let instance = useCurrentInstance();
  let model = useAiGatewayModel(instance.data?.id, modelSlug);
  let catalog = model.data;
  let usedBy = rulesUsingModel(definition, modelSlug);

  return (
    <>
      <KeyValues>
        <span>Lab</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <LabLogo
            lab={
              catalog
                ? { slug: catalog.lab.slug, name: catalog.lab.name }
                : labSlugFromModel(modelSlug)
            }
            size={20}
          />
          {catalog?.lab.name ?? labSlugFromModel(modelSlug)}
        </span>
        <span>Model Name</span>
        <Mono>{modelSlug}</Mono>
        {catalog?.pricing && (
          <>
            <span>Input</span>
            <span>{formatPricePerMillion(catalog.pricing.input, { withUnit: true })}</span>
            <span>Output</span>
            <span>{formatPricePerMillion(catalog.pricing.output, { withUnit: true })}</span>
          </>
        )}
        {catalog?.contextWindow ? (
          <>
            <span>Context</span>
            <span>{formatContext(catalog.contextWindow)} tokens</span>
          </>
        ) : null}
      </KeyValues>

      {catalog && !isModelAvailable(catalog) && (
        <Callout color="orange">
          This instance has no connection that can serve this model, so requests routed here
          are skipped. Add a connection or replace the model.
        </Callout>
      )}
      {catalog?.pricing?.available && (
        <Note>Cheapest route this instance can use, via {catalog.pricing.provider}.</Note>
      )}

      {!readOnly && (
        <ModelPicker
          label="Replace Everywhere"
          size="2"
          description="Swap this model in every rule and the default route."
          includeVirtualModels={false}
          value={null}
          valueLabel=""
          onChange={value => {
            if (!value || value == modelSlug) return;
            update(draft => replaceModelEverywhere(draft, modelSlug, value));
            onSelect(graphNodeIds.model(value));
          }}
        />
      )}

      <SectionTitle>Used By</SectionTitle>
      <Stack $gap={6}>
        {usedBy.map(item => (
          <RefButton key={item.id} type="button" onClick={() => onSelect(item.id)}>
            {item.label}
            <RiArrowRightSLine />
          </RefButton>
        ))}
      </Stack>
    </>
  );
};

let headFor = (definition: DraftDefinition, selection: string, slug: string) => {
  if (selection == graphNodeIds.request)
    return { eyebrow: 'Request', title: slug, mono: true };
  if (selection == graphNodeIds.decision) {
    return { eyebrow: 'Decision Model', title: definition.decision?.model ?? '', mono: false };
  }
  if (selection == graphNodeIds.fallback) {
    return { eyebrow: 'Otherwise', title: 'Default Models', mono: false };
  }

  let ruleIndex = definition.rules.findIndex(
    rule => graphNodeIds.rule(rule._key) == selection
  );
  if (ruleIndex >= 0) {
    let rule = definition.rules[ruleIndex];
    return {
      eyebrow: `Rule ${ruleIndex + 1}`,
      title: rule.description || rule.id,
      mono: !rule.description
    };
  }

  return { eyebrow: 'Model', title: selection.replace(/^model-/, ''), mono: true };
};

export let VirtualModelInspector = (props: InspectorProps) => {
  let { definition, update, selection, onSelect, readOnly, slug, issues } = props;
  let head = headFor(definition, selection, slug);

  let ruleIndex = definition.rules.findIndex(
    rule => graphNodeIds.rule(rule._key) == selection
  );
  let rule = definition.rules[ruleIndex];

  let moveRule = (offset: number) =>
    update(draft => {
      let [item] = draft.rules.splice(ruleIndex, 1);
      draft.rules.splice(ruleIndex + offset, 0, item);
    });

  let deleteRule = () => {
    if (!rule) return;
    update(draft => {
      draft.rules = draft.rules.filter(item => item._key != rule._key);
    });
    onSelect(null);
  };

  let section = (() => {
    if (selection == graphNodeIds.request) return <RequestSection {...props} />;
    if (selection == graphNodeIds.decision) return <DecisionSection {...props} />;
    if (selection == graphNodeIds.fallback) return <FallbackSection {...props} />;
    if (rule) return <RuleSection {...props} ruleKey={rule._key} />;
    if (selection.startsWith('model-')) {
      return <ModelDetails {...props} modelSlug={selection.replace(/^model-/, '')} />;
    }
    return null;
  })();

  return (
    <Inspector aria-label="Inspector">
      <InspectorHead>
        <div style={{ minWidth: 0 }}>
          <InspectorEyebrow>{head.eyebrow}</InspectorEyebrow>
          <InspectorTitle $mono={head.mono}>{head.title}</InspectorTitle>
        </div>
        <InspectorActions>
          {rule && !readOnly && (
            <>
              <IconButton
                label="Move Up"
                icon={<RiArrowUpLine />}
                onClick={() => moveRule(-1)}
                disabled={ruleIndex == 0}
              />
              <IconButton
                label="Move Down"
                icon={<RiArrowDownLine />}
                onClick={() => moveRule(1)}
                disabled={ruleIndex == definition.rules.length - 1}
              />
              <IconButton
                label="Delete Rule"
                icon={<RiDeleteBinLine />}
                onClick={deleteRule}
              />
            </>
          )}
          <IconButton label="Close" icon={<RiCloseLine />} onClick={() => onSelect(null)} />
        </InspectorActions>
      </InspectorHead>
      <InspectorBody>
        <IssueList definition={definition} issues={issues} nodeId={selection} />
        {section}
      </InspectorBody>
    </Inspector>
  );
};
