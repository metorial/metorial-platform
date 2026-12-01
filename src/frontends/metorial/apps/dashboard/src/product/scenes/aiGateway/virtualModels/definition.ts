import type {
  DashboardInstanceAiGatewayVirtualModelsGetOutput,
  DashboardInstanceAiGatewayVirtualModelsUpdateBody
} from '@metorial/dashboard-sdk';

export let definitionLimits = {
  rules: 32,
  signals: 16,
  targetsPerRule: 8,
  expressionLength: 2000,
  instructionsLength: 2000,
  optionLength: 500,
  choiceOptions: { min: 2, max: 32 },
  scoreLevels: { min: 2, max: 10 },
  ruleIdLength: 64,
  descriptionLength: 500,
  metadataKeyLength: 64,
  weight: { min: 1, max: 1000 },
  timeoutMs: { min: 50, max: 5000 },
  priorTurns: { min: 0, max: 10 },
  maxChars: { min: 500, max: 32_000 },
  ttlSeconds: { min: 60, max: 86_400 },
  temperature: { min: 0, max: 2 }
};

export let decisionDefaults = {
  timeoutMs: 400,
  onError: 'default' as const,
  priorTurns: 3,
  maxChars: 8000,
  includeSystem: true,
  includeToolNames: true
};

export let stickinessDefaults = { metadataKey: 'session_id', ttlSeconds: 3600 };

export type VirtualModel = DashboardInstanceAiGatewayVirtualModelsGetOutput;
export type VirtualModelVersion = NonNullable<VirtualModel['currentVersion']>;
export type LiveDefinition = VirtualModelVersion['definition'];
export type DefinitionInput = NonNullable<
  DashboardInstanceAiGatewayVirtualModelsUpdateBody['definition']
>;
export type RuleInput = DefinitionInput['rules'][number];
export type TargetInput = RuleInput['models'][number];
export type OverridesInput = NonNullable<RuleInput['overrides']>;
export type DecisionInput = NonNullable<DefinitionInput['decision']>;
export type DecisionModel = DecisionInput['model'];
export type SignalInput = NonNullable<DefinitionInput['signals']>[string];
export type SignalType = SignalInput['type'];
export type ReasoningEffort = NonNullable<OverridesInput['reasoningEffort']>;

export type DraftRule = RuleInput & { _key: string };
export type DraftDefinition = Omit<DefinitionInput, 'rules'> & { rules: DraftRule[] };

export type DefinitionIssue = { path: string; message: string };

export let decisionModels: DecisionModel[] = ['clef-flash', 'clef', 'jev'];

export let reasoningEfforts: ReasoningEffort[] = ['minimal', 'low', 'medium', 'high'];

export let signalTypes: SignalType[] = ['choice', 'boolean', 'score'];

let ruleIdPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
let signalNamePattern = /^[a-z][a-z0-9_]*$/;
let signalReferencePattern = /\bsignals\.([a-zA-Z_][a-zA-Z0-9_]*)/g;

let isObject = (value: unknown): value is Record<string, any> =>
  typeof value == 'object' && value !== null && !Array.isArray(value);

let dropNulls = (value: any): any => {
  if (Array.isArray(value)) return value.map(dropNulls);
  if (!isObject(value) || value instanceof Date) return value;

  let result: Record<string, any> = {};
  for (let [key, entry] of Object.entries(value)) {
    if (entry === null || entry === undefined) continue;
    result[key] = dropNulls(entry);
  }

  return result;
};

let nonEmpty = <T extends object>(value: T | undefined) =>
  value && Object.keys(value).length ? value : undefined;

let normalizeTargets = (models: TargetInput[]) =>
  models.map(target =>
    target.weight === undefined
      ? { model: target.model }
      : { model: target.model, weight: target.weight }
  );

export let normalizeDefinition = (raw: LiveDefinition | DefinitionInput): DefinitionInput => {
  let definition = dropNulls(raw) as DefinitionInput;
  let { context, ...decision } = definition.decision ?? ({} as DecisionInput);

  return {
    ...(definition.decision
      ? { decision: nonEmpty(context) ? { ...decision, context } : decision }
      : {}),
    ...(nonEmpty(definition.signals) ? { signals: definition.signals } : {}),
    rules: (definition.rules ?? []).map(rule => ({
      id: rule.id,
      ...(rule.description ? { description: rule.description } : {}),
      when: rule.when,
      models: normalizeTargets(rule.models ?? []),
      ...(nonEmpty(rule.overrides) ? { overrides: rule.overrides } : {})
    })),
    default: {
      models: normalizeTargets(definition.default?.models ?? []),
      ...(nonEmpty(definition.default?.overrides)
        ? { overrides: definition.default.overrides }
        : {})
    },
    ...(definition.stickiness ? { stickiness: definition.stickiness } : {})
  };
};

export let liveRuleKey = (index: number) => `r${index}`;

export let generateRuleKey = () => `k${Math.random().toString(36).slice(2, 10)}`;

export let toDraft = (
  raw: LiveDefinition | DefinitionInput | null | undefined,
  previous?: DraftDefinition | null
): DraftDefinition => {
  let definition = raw ? normalizeDefinition(raw) : emptyDefinition();
  let used = new Set<string>();
  let previousRules = previous?.rules ?? [];

  return {
    ...definition,
    rules: definition.rules.map((rule, index) => {
      let match =
        previousRules.find(
          candidate => candidate.id == rule.id && !used.has(candidate._key)
        ) ??
        (previousRules[index] && !used.has(previousRules[index]._key)
          ? previousRules[index]
          : undefined);
      let key = match ? match._key : previous ? generateRuleKey() : liveRuleKey(index);
      used.add(key);

      return { ...rule, _key: key };
    })
  };
};

export let toDefinitionInput = (draft: DraftDefinition): DefinitionInput =>
  normalizeDefinition({
    ...draft,
    rules: draft.rules.map(({ _key, ...rule }) => rule)
  });

export let emptyDefinition = (model = ''): DefinitionInput => ({
  rules: [],
  default: { models: [{ model }] }
});

let snakeDecision = (decision: DecisionInput) => ({
  model: decision.model,
  connection_id: decision.connectionId,
  timeout_ms: decision.timeoutMs,
  on_error: decision.onError,
  context: decision.context && {
    prior_turns: decision.context.priorTurns,
    max_chars: decision.context.maxChars,
    include_system: decision.context.includeSystem,
    include_tool_names: decision.context.includeToolNames
  }
});

let snakeOverrides = (overrides: OverridesInput | undefined) =>
  overrides && {
    reasoning_effort: overrides.reasoningEffort,
    max_output_tokens: overrides.maxOutputTokens,
    temperature: overrides.temperature
  };

let snakeTargets = (models: TargetInput[]) =>
  models.map(target => ({ model: target.model, weight: target.weight }));

export let toApiDefinition = (definition: DefinitionInput): Record<string, any> =>
  dropNulls({
    decision: definition.decision && snakeDecision(definition.decision),
    signals: definition.signals,
    rules: definition.rules.map(rule => ({
      id: rule.id,
      description: rule.description,
      when: rule.when,
      models: snakeTargets(rule.models),
      overrides: snakeOverrides(rule.overrides)
    })),
    default: {
      models: snakeTargets(definition.default.models),
      overrides: snakeOverrides(definition.default.overrides)
    },
    stickiness: definition.stickiness && {
      metadata_key: definition.stickiness.metadataKey,
      ttl_seconds: definition.stickiness.ttlSeconds
    }
  });

export let toDefinitionJson = (definition: DefinitionInput) =>
  JSON.stringify(toApiDefinition(definition), null, 2);

export let definitionsEqual = (a: DefinitionInput, b: DefinitionInput) =>
  toDefinitionJson(normalizeDefinition(a)) == toDefinitionJson(normalizeDefinition(b));

export type DefinitionParseResult =
  { ok: true; definition: DefinitionInput } | { ok: false; message: string };

class ParseError extends Error {}

let fail = (path: string, message: string): never => {
  throw new ParseError(path ? `${path}: ${message}` : message);
};

let readString = (value: unknown, path: string, optional = false) => {
  if (value === undefined && optional) return undefined;
  if (typeof value != 'string') return fail(path, 'expected a string');
  return value;
};

let readNumber = (value: unknown, path: string) => {
  if (value === undefined) return undefined;
  if (typeof value != 'number') return fail(path, 'expected a number');
  return value;
};

let readBoolean = (value: unknown, path: string) => {
  if (value === undefined) return undefined;
  if (typeof value != 'boolean') return fail(path, 'expected true or false');
  return value;
};

let readObject = (value: unknown, path: string, allowedKeys?: string[]) => {
  if (!isObject(value)) return fail(path, 'expected an object');

  let unknown = allowedKeys && Object.keys(value).find(key => !allowedKeys.includes(key));
  if (unknown) fail(path ? `${path}.${unknown}` : unknown, 'unknown field');

  return value;
};

let readArray = (value: unknown, path: string) => {
  if (!Array.isArray(value)) return fail(path, 'expected an array');
  return value;
};

let readEnum = <T extends string>(value: unknown, options: readonly T[], path: string) => {
  if (value === undefined) return undefined;
  if (typeof value != 'string' || !options.includes(value as T)) {
    return fail(path, `expected one of ${options.join(', ')}`);
  }

  return value as T;
};

let readTargets = (value: unknown, path: string): TargetInput[] =>
  readArray(value, path).map((entry, index) => {
    let target = readObject(entry, `${path}.${index}`, ['model', 'weight']);
    let weight = readNumber(target.weight, `${path}.${index}.weight`);

    return {
      model: readString(target.model, `${path}.${index}.model`) as string,
      ...(weight === undefined ? {} : { weight })
    };
  });

let readOverrides = (value: unknown, path: string): OverridesInput | undefined => {
  if (value === undefined) return undefined;
  let overrides = readObject(value, path, [
    'reasoning_effort',
    'max_output_tokens',
    'temperature'
  ]);

  return {
    reasoningEffort: readEnum(
      overrides.reasoning_effort,
      reasoningEfforts,
      `${path}.reasoning_effort`
    ),
    maxOutputTokens: readNumber(overrides.max_output_tokens, `${path}.max_output_tokens`),
    temperature: readNumber(overrides.temperature, `${path}.temperature`)
  };
};

let readSignal = (value: unknown, path: string): SignalInput => {
  let signal = readObject(value, path, ['type', 'instructions', 'options', 'levels']);
  let type = readEnum(signal.type, signalTypes, `${path}.type`);
  let instructions = readString(signal.instructions, `${path}.instructions`) as string;

  if (type == 'choice') {
    let options = readObject(signal.options, `${path}.options`);
    for (let [key, description] of Object.entries(options)) {
      readString(description, `${path}.options.${key}`);
    }

    return { type, instructions, options: options as Record<string, string> };
  }

  if (type == 'score') {
    let levels = readArray(signal.levels, `${path}.levels`).map(
      (level, index) => readString(level, `${path}.levels.${index}`) as string
    );

    return { type, instructions, levels };
  }

  if (type == 'boolean') return { type, instructions };

  return fail(`${path}.type`, 'expected one of choice, boolean, score');
};

export let parseDefinitionJson = (text: string): DefinitionParseResult => {
  let json: unknown;

  try {
    json = JSON.parse(text);
  } catch (error) {
    return { ok: false, message: (error as Error).message };
  }

  try {
    let root = readObject(json, '', ['decision', 'signals', 'rules', 'default', 'stickiness']);
    let decision =
      root.decision === undefined
        ? undefined
        : readObject(root.decision, 'decision', [
            'model',
            'connection_id',
            'timeout_ms',
            'on_error',
            'context'
          ]);
    let context =
      decision?.context === undefined
        ? undefined
        : readObject(decision.context, 'decision.context', [
            'prior_turns',
            'max_chars',
            'include_system',
            'include_tool_names'
          ]);
    let stickiness =
      root.stickiness === undefined
        ? undefined
        : readObject(root.stickiness, 'stickiness', ['metadata_key', 'ttl_seconds']);
    let defaults = readObject(root.default, 'default', ['models', 'overrides']);

    let signals: Record<string, SignalInput> | undefined;
    if (root.signals !== undefined) {
      signals = {};
      for (let [name, signal] of Object.entries(readObject(root.signals, 'signals'))) {
        signals[name] = readSignal(signal, `signals.${name}`);
      }
    }

    let definition: DefinitionInput = {
      decision: decision && {
        model:
          readEnum(decision.model, decisionModels, 'decision.model') ??
          fail('decision.model', 'required'),
        connectionId: readString(decision.connection_id, 'decision.connection_id', true),
        timeoutMs: readNumber(decision.timeout_ms, 'decision.timeout_ms'),
        onError: readEnum(
          decision.on_error,
          ['default', 'fail'] as const,
          'decision.on_error'
        ),
        context: context && {
          priorTurns: readNumber(context.prior_turns, 'decision.context.prior_turns'),
          maxChars: readNumber(context.max_chars, 'decision.context.max_chars'),
          includeSystem: readBoolean(
            context.include_system,
            'decision.context.include_system'
          ),
          includeToolNames: readBoolean(
            context.include_tool_names,
            'decision.context.include_tool_names'
          )
        }
      },
      signals,
      rules: readArray(root.rules ?? [], 'rules').map((entry, index) => {
        let path = `rules.${index}`;
        let rule = readObject(entry, path, [
          'id',
          'description',
          'when',
          'models',
          'overrides'
        ]);

        return {
          id: readString(rule.id, `${path}.id`) as string,
          description: readString(rule.description, `${path}.description`, true),
          when: readString(rule.when, `${path}.when`) as string,
          models: readTargets(rule.models, `${path}.models`),
          overrides: readOverrides(rule.overrides, `${path}.overrides`)
        };
      }),
      default: {
        models: readTargets(defaults.models, 'default.models'),
        overrides: readOverrides(defaults.overrides, 'default.overrides')
      },
      stickiness: stickiness && {
        metadataKey: readString(stickiness.metadata_key, 'stickiness.metadata_key') as string,
        ttlSeconds: readNumber(stickiness.ttl_seconds, 'stickiness.ttl_seconds')
      }
    };

    return { ok: true, definition: normalizeDefinition(definition) };
  } catch (error) {
    if (error instanceof ParseError) return { ok: false, message: error.message };
    throw error;
  }
};

let isIntegerBetween = (value: number, range: { min: number; max: number }) =>
  Number.isInteger(value) && value >= range.min && value <= range.max;

let checkTargets = (models: TargetInput[], path: string, issues: DefinitionIssue[]) => {
  if (!models.length) issues.push({ path, message: 'Route to at least one model.' });
  if (models.length > definitionLimits.targetsPerRule) {
    issues.push({
      path,
      message: `Route to at most ${definitionLimits.targetsPerRule} models.`
    });
  }

  models.forEach((target, index) => {
    if (!target.model.trim()) {
      issues.push({ path: `${path}.${index}.model`, message: 'Pick a model.' });
    }

    if (
      target.weight !== undefined &&
      !isIntegerBetween(target.weight, definitionLimits.weight)
    ) {
      issues.push({
        path: `${path}.${index}.weight`,
        message: `Weights are whole numbers from ${definitionLimits.weight.min} to ${definitionLimits.weight.max}.`
      });
    }
  });
};

let checkOverrides = (
  overrides: OverridesInput | undefined,
  path: string,
  issues: DefinitionIssue[]
) => {
  if (!overrides) return;

  let { temperature, maxOutputTokens } = overrides;
  if (
    temperature !== undefined &&
    (temperature < definitionLimits.temperature.min ||
      temperature > definitionLimits.temperature.max)
  ) {
    issues.push({ path: `${path}.temperature`, message: 'Temperature is between 0 and 2.' });
  }

  if (
    maxOutputTokens !== undefined &&
    !(Number.isInteger(maxOutputTokens) && maxOutputTokens >= 1)
  ) {
    issues.push({
      path: `${path}.max_output_tokens`,
      message: 'Max output tokens is a whole number of at least 1.'
    });
  }
};

export let getSignalReferences = (expression: string) =>
  [...expression.matchAll(signalReferencePattern)].map(match => match[1]);

export let getDefinitionIssues = (definition: DefinitionInput): DefinitionIssue[] => {
  let issues: DefinitionIssue[] = [];
  let signals = definition.signals ?? {};
  let signalNames = Object.keys(signals);
  let seenRuleIds = new Set<string>();

  if (definition.rules.length > definitionLimits.rules) {
    issues.push({ path: 'rules', message: `Use at most ${definitionLimits.rules} rules.` });
  }

  definition.rules.forEach((rule, index) => {
    let path = `rules.${index}`;

    if (!rule.id) issues.push({ path: `${path}.id`, message: 'Give the rule an ID.' });
    else if (!ruleIdPattern.test(rule.id) || rule.id.length > definitionLimits.ruleIdLength) {
      issues.push({
        path: `${path}.id`,
        message: 'Rule IDs are lowercase kebab-case, e.g. long-context.'
      });
    } else if (seenRuleIds.has(rule.id)) {
      issues.push({
        path: `${path}.id`,
        message: `Another rule already uses the ID ${rule.id}.`
      });
    }
    seenRuleIds.add(rule.id);

    if ((rule.description ?? '').length > definitionLimits.descriptionLength) {
      issues.push({
        path: `${path}.description`,
        message: `Descriptions are at most ${definitionLimits.descriptionLength} characters.`
      });
    }

    if (!rule.when.trim()) issues.push({ path: `${path}.when`, message: 'Add a condition.' });
    else if (rule.when.length > definitionLimits.expressionLength) {
      issues.push({
        path: `${path}.when`,
        message: `Conditions are at most ${definitionLimits.expressionLength} characters.`
      });
    }

    for (let name of new Set(getSignalReferences(rule.when))) {
      if (!definition.decision) {
        issues.push({
          path: `${path}.when`,
          message: `Reads signals.${name}, but there is no decision model.`
        });
      } else if (!signalNames.includes(name)) {
        issues.push({ path: `${path}.when`, message: `There is no signal named ${name}.` });
      }
    }

    checkTargets(rule.models, `${path}.models`, issues);
    checkOverrides(rule.overrides, `${path}.overrides`, issues);
  });

  checkTargets(definition.default.models, 'default.models', issues);
  checkOverrides(definition.default.overrides, 'default.overrides', issues);

  if (signalNames.length && !definition.decision) {
    issues.push({ path: 'signals', message: 'Signals need a decision model to answer them.' });
  }

  if (signalNames.length > definitionLimits.signals) {
    issues.push({
      path: 'signals',
      message: `Use at most ${definitionLimits.signals} signals.`
    });
  }

  for (let [name, signal] of Object.entries(signals)) {
    let path = `signals.${name}`;

    if (!signalNamePattern.test(name)) {
      issues.push({
        path,
        message: `Signal names start with a letter and use lowercase letters, digits and underscores.`
      });
    }

    if (!signal.instructions.trim()) {
      issues.push({ path: `${path}.instructions`, message: 'Describe what to decide.' });
    } else if (signal.instructions.length > definitionLimits.instructionsLength) {
      issues.push({
        path: `${path}.instructions`,
        message: `Instructions are at most ${definitionLimits.instructionsLength} characters.`
      });
    }

    if (signal.type == 'choice') {
      let count = Object.keys(signal.options).length;
      let { min, max } = definitionLimits.choiceOptions;
      if (count < min || count > max) {
        issues.push({
          path: `${path}.options`,
          message: `Choice signals have ${min} to ${max} options.`
        });
      }
    }

    if (signal.type == 'score') {
      let { min, max } = definitionLimits.scoreLevels;
      if (signal.levels.length < min || signal.levels.length > max) {
        issues.push({
          path: `${path}.levels`,
          message: `Score signals have ${min} to ${max} levels.`
        });
      }

      signal.levels.forEach((level, index) => {
        if (!level.trim()) {
          issues.push({ path: `${path}.levels.${index}`, message: 'Describe the level.' });
        }
      });
    }
  }

  let decision = definition.decision;
  if (decision) {
    if (
      decision.timeoutMs !== undefined &&
      !isIntegerBetween(decision.timeoutMs, definitionLimits.timeoutMs)
    ) {
      issues.push({
        path: 'decision.timeout_ms',
        message: `The timeout is ${definitionLimits.timeoutMs.min} to ${definitionLimits.timeoutMs.max}ms.`
      });
    }

    let priorTurns = decision.context?.priorTurns;
    if (
      priorTurns !== undefined &&
      !isIntegerBetween(priorTurns, definitionLimits.priorTurns)
    ) {
      issues.push({
        path: 'decision.context.prior_turns',
        message: 'Prior turns is a whole number from 0 to 10.'
      });
    }

    let maxChars = decision.context?.maxChars;
    if (maxChars !== undefined && !isIntegerBetween(maxChars, definitionLimits.maxChars)) {
      issues.push({
        path: 'decision.context.max_chars',
        message: 'Max characters is a whole number from 500 to 32,000.'
      });
    }
  }

  let stickiness = definition.stickiness;
  if (stickiness) {
    if (!stickiness.metadataKey.trim()) {
      issues.push({ path: 'stickiness.metadata_key', message: 'Name the metadata key.' });
    } else if (stickiness.metadataKey.length > definitionLimits.metadataKeyLength) {
      issues.push({
        path: 'stickiness.metadata_key',
        message: `Metadata keys are at most ${definitionLimits.metadataKeyLength} characters.`
      });
    }

    if (
      stickiness.ttlSeconds !== undefined &&
      !isIntegerBetween(stickiness.ttlSeconds, definitionLimits.ttlSeconds)
    ) {
      issues.push({
        path: 'stickiness.ttl_seconds',
        message: 'Stickiness lasts 1 minute to 24 hours.'
      });
    }
  }

  return issues;
};

export let graphNodeIds = {
  request: 'request',
  decision: 'decision',
  fallback: 'default',
  rule: (key: string) => `rule-${key}`,
  model: (slug: string) => `model-${slug}`
};

export let nodeIdForIssuePath = (draft: DraftDefinition, path: string | null | undefined) => {
  if (!path) return null;

  let [head, index] = path.split('.');

  if (head == 'rules' && index !== undefined) {
    let rule = draft.rules[Number(index)];
    return rule ? graphNodeIds.rule(rule._key) : null;
  }

  if (head == 'default') return graphNodeIds.fallback;
  if (head == 'decision' || head == 'signals') {
    return draft.decision ? graphNodeIds.decision : graphNodeIds.request;
  }
  if (head == 'stickiness') return graphNodeIds.request;

  return null;
};

export let countIssuesByNode = (draft: DraftDefinition, issues: DefinitionIssue[]) => {
  let counts: Record<string, number> = {};

  for (let issue of issues) {
    let nodeId = nodeIdForIssuePath(draft, issue.path);
    if (nodeId) counts[nodeId] = (counts[nodeId] ?? 0) + 1;
  }

  return counts;
};

export let toRuleId = (input: string) =>
  input
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+/, '')
    .slice(0, definitionLimits.ruleIdLength);

export let toSignalName = (input: string) =>
  input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^[^a-z]+/, '');

export let uniqueRuleId = (definition: { rules: { id: string }[] }, base = 'rule') => {
  let taken = new Set(definition.rules.map(rule => rule.id));
  for (let index = definition.rules.length + 1; ; index++) {
    let id = `${base}-${index}`;
    if (!taken.has(id)) return id;
  }
};

export let createRule = (definition: DraftDefinition): DraftRule => ({
  _key: generateRuleKey(),
  id: uniqueRuleId(definition),
  description: 'New rule',
  when: 'request.has_images',
  models: [{ model: definition.default.models[0]?.model ?? '' }]
});

export let getTargetModels = (definition: DefinitionInput) => [
  ...new Set(
    [...definition.rules.flatMap(rule => rule.models), ...definition.default.models]
      .map(target => target.model)
      .filter(Boolean)
  )
];

export let readsSignals = (definition: DefinitionInput) =>
  definition.rules.some(rule => getSignalReferences(rule.when).length > 0);

export let targetWeight = (target: TargetInput) => target.weight ?? 1;

export let targetShare = (models: TargetInput[], index: number) => {
  let total = models.reduce((sum, target) => sum + Math.max(0, targetWeight(target)), 0);
  if (!total) return 0;
  return Math.round((Math.max(0, targetWeight(models[index])) / total) * 100);
};

export let replaceModelEverywhere = (draft: DraftDefinition, from: string, to: string) => {
  for (let target of [...draft.rules.flatMap(rule => rule.models), ...draft.default.models]) {
    if (target.model == from) target.model = to;
  }
};

export let appendCondition = (when: string, expression: string) => {
  let current = when.trim();
  if (!current || current == 'true') return expression;
  return current.includes('||')
    ? `(${current}) && ${expression}`
    : `${current} && ${expression}`;
};

export type ConditionSnippet = { label: string; expression: string };

export let conditionSnippets = (definition: DefinitionInput): ConditionSnippet[] => [
  ...Object.entries(definition.decision ? (definition.signals ?? {}) : {}).flatMap(
    ([name, signal]): ConditionSnippet[] => {
      if (signal.type == 'choice') {
        return Object.keys(signal.options).map(option => ({
          label: `${name} is ${option}`,
          expression: `signals.${name}.choice == '${option}'`
        }));
      }

      if (signal.type == 'score') {
        return [
          {
            label: `${name} is high`,
            expression: `signals.${name}.level >= ${Math.max(1, signal.levels.length - 1)}`
          }
        ];
      }

      return [{ label: name, expression: `signals.${name}.value` }];
    }
  ),
  { label: 'has images', expression: 'request.has_images' },
  { label: 'uses tools', expression: 'request.tool_count > 0' },
  { label: 'long input', expression: 'request.input_tokens > 64000' },
  { label: 'continuation', expression: 'request.is_continuation' },
  { label: 'token tier', expression: "token.metadata.tier == 'pro'" }
];

export let routingSummary = (
  definition: LiveDefinition | DefinitionInput | null | undefined
) => {
  let normalized = definition ? normalizeDefinition(definition) : null;

  return {
    models: normalized ? getTargetModels(normalized) : [],
    rules: normalized?.rules.length ?? 0,
    decision: !!normalized?.decision
  };
};

export let remapPositionsToLive = (
  draft: DraftDefinition,
  positions: Record<string, { x: number; y: number }>
) => {
  let result: Record<string, { x: number; y: number }> = {};

  for (let [id, position] of Object.entries(positions)) {
    let index = draft.rules.findIndex(rule => graphNodeIds.rule(rule._key) == id);
    if (index >= 0) result[graphNodeIds.rule(liveRuleKey(index))] = position;
    else if (!id.startsWith('rule-')) result[id] = position;
  }

  return result;
};
