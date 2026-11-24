import { describe, expect, it } from 'vitest';
import {
  appendCondition,
  conditionSnippets,
  countIssuesByNode,
  createRule,
  definitionsEqual,
  getDefinitionIssues,
  getTargetModels,
  type LiveDefinition,
  nodeIdForIssuePath,
  parseDefinitionJson,
  remapPositionsToLive,
  replaceModelEverywhere,
  routingSummary,
  targetShare,
  toApiDefinition,
  toDefinitionInput,
  toDefinitionJson,
  toDraft,
  toRuleId,
  uniqueRuleId
} from './definition';

let live: LiveDefinition = {
  decision: {
    model: 'clef-flash',
    connectionId: null,
    timeoutMs: 400,
    onError: 'default',
    context: { priorTurns: null, maxChars: null, includeSystem: null, includeToolNames: null }
  },
  signals: {
    complexity: {
      type: 'choice',
      instructions: 'How hard is the request?',
      options: { simple: 'Easy', hard: 'Hard' }
    }
  },
  rules: [
    {
      id: 'hard',
      description: 'Hard requests',
      when: "signals.complexity.choice == 'hard'",
      models: [{ model: 'anthropic/claude-opus-4.5', weight: null }],
      overrides: { reasoningEffort: 'high', maxOutputTokens: null, temperature: null }
    },
    {
      id: 'vision',
      description: null,
      when: 'request.has_images',
      models: [
        { model: 'openai/gpt-5-mini', weight: 3 },
        { model: 'anthropic/claude-haiku-4.5', weight: 1 }
      ],
      overrides: null
    }
  ],
  default: {
    models: [{ model: 'anthropic/claude-sonnet-4.5', weight: null }],
    overrides: null
  },
  stickiness: { metadataKey: 'session_id', ttlSeconds: 3600 }
};

describe('drafts', () => {
  it('drops nulls and empty objects from the live definition', () => {
    let draft = toDraft(live);

    expect(draft.decision).toEqual({
      model: 'clef-flash',
      timeoutMs: 400,
      onError: 'default'
    });
    expect(draft.rules[0].overrides).toEqual({ reasoningEffort: 'high' });
    expect(draft.rules[0].models).toEqual([{ model: 'anthropic/claude-opus-4.5' }]);
    expect(draft.rules[1]).not.toHaveProperty('description');
    expect(draft.rules[1]).not.toHaveProperty('overrides');
    expect(draft.default).toEqual({ models: [{ model: 'anthropic/claude-sonnet-4.5' }] });
  });

  it('gives live rules stable keys', () => {
    expect(toDraft(live).rules.map(rule => rule._key)).toEqual(['r0', 'r1']);
    expect(toDraft(live).rules.map(rule => rule._key)).toEqual(['r0', 'r1']);
  });

  it('strips internal keys before saving', () => {
    let input = toDefinitionInput(toDraft(live));

    expect(JSON.stringify(input)).not.toContain('_key');
    expect(input.rules.map(rule => rule.id)).toEqual(['hard', 'vision']);
  });

  it('keeps rule keys when a definition replaces the draft', () => {
    let previous = toDraft(live);
    let reordered = toDefinitionInput(previous);
    reordered.rules.reverse();
    reordered.rules.push({ id: 'new-one', when: 'true', models: [{ model: 'x/y' }] });

    let next = toDraft(reordered, previous);

    expect(next.rules[0]._key).toBe('r1');
    expect(next.rules[1]._key).toBe('r0');
    expect(next.rules[2]._key).toMatch(/^k/);
  });

  it('compares definitions regardless of nulls', () => {
    expect(definitionsEqual(live as any, toDefinitionInput(toDraft(live)))).toBe(true);

    let changed = toDefinitionInput(toDraft(live));
    changed.rules[1].when = 'request.tool_count > 0';
    expect(definitionsEqual(live as any, changed)).toBe(false);
  });
});

describe('json', () => {
  it('serializes in the API shape', () => {
    let api = toApiDefinition(toDefinitionInput(toDraft(live)));

    expect(api.decision).toEqual({
      model: 'clef-flash',
      timeout_ms: 400,
      on_error: 'default'
    });
    expect(api.rules[0].overrides).toEqual({ reasoning_effort: 'high' });
    expect(api.stickiness).toEqual({ metadata_key: 'session_id', ttl_seconds: 3600 });
    expect(api.signals.complexity.options).toEqual({ simple: 'Easy', hard: 'Hard' });
  });

  it('round-trips through JSON', () => {
    let input = toDefinitionInput(toDraft(live));
    let parsed = parseDefinitionJson(toDefinitionJson(input));

    expect(parsed).toEqual({ ok: true, definition: input });
  });

  it('reports syntax errors', () => {
    let parsed = parseDefinitionJson('{ "rules": [');
    expect(parsed.ok).toBe(false);
  });

  it('reports wrong types with their path', () => {
    let parsed = parseDefinitionJson(
      JSON.stringify({ rules: [{ id: 'a', when: 1, models: [] }], default: { models: [] } })
    );

    expect(parsed).toEqual({ ok: false, message: 'rules.0.when: expected a string' });
  });

  it('rejects unknown fields such as camelCase keys', () => {
    let parsed = parseDefinitionJson(
      JSON.stringify({
        decision: { model: 'clef', timeoutMs: 300 },
        rules: [],
        default: { models: [{ model: 'a/b' }] }
      })
    );

    expect(parsed).toEqual({ ok: false, message: 'decision.timeoutMs: unknown field' });
  });

  it('requires a default', () => {
    let parsed = parseDefinitionJson(JSON.stringify({ rules: [] }));
    expect(parsed).toEqual({ ok: false, message: 'default: expected an object' });
  });
});

describe('issues', () => {
  it('accepts a valid definition', () => {
    expect(getDefinitionIssues(toDefinitionInput(toDraft(live)))).toEqual([]);
  });

  it('flags rule ids, conditions, targets and weights', () => {
    let input = toDefinitionInput(toDraft(live));
    input.rules[0].id = 'Not Kebab';
    input.rules[1].id = 'hard';
    input.rules.push({ id: 'hard', when: ' ', models: [] });
    input.default.models = [{ model: 'a/b', weight: 0 }];

    let paths = getDefinitionIssues(input).map(issue => issue.path);

    expect(paths).toEqual([
      'rules.0.id',
      'rules.2.id',
      'rules.2.when',
      'rules.2.models',
      'default.models.0.weight'
    ]);
  });

  it('flags signals without a decision model and unknown signals', () => {
    let input = toDefinitionInput(toDraft(live));
    input.rules[1].when = 'signals.mood.value';

    expect(getDefinitionIssues(input)).toEqual([
      { path: 'rules.1.when', message: 'There is no signal named mood.' }
    ]);

    delete input.decision;
    let paths = getDefinitionIssues(input).map(issue => issue.path);
    expect(paths).toContain('rules.0.when');
    expect(paths).toContain('signals');
  });

  it('flags signal shapes and ranges', () => {
    let input = toDefinitionInput(toDraft(live));
    input.signals = {
      Bad: { type: 'boolean', instructions: '' },
      tier: { type: 'choice', instructions: 'Tier?', options: { one: '' } },
      level: { type: 'score', instructions: 'Level?', levels: ['low', ''] }
    };
    input.rules = [];
    input.decision = { model: 'clef', timeoutMs: 10, context: { priorTurns: 11 } };
    input.stickiness = { metadataKey: '', ttlSeconds: 30 };

    expect(getDefinitionIssues(input).map(issue => issue.path)).toEqual([
      'signals.Bad',
      'signals.Bad.instructions',
      'signals.tier.options',
      'signals.level.levels.1',
      'decision.timeout_ms',
      'decision.context.prior_turns',
      'stickiness.metadata_key',
      'stickiness.ttl_seconds'
    ]);
  });

  it('maps issue paths onto graph nodes', () => {
    let draft = toDraft(live);

    expect(nodeIdForIssuePath(draft, 'rules.1.models.0.weight')).toBe('rule-r1');
    expect(nodeIdForIssuePath(draft, 'default.models')).toBe('default');
    expect(nodeIdForIssuePath(draft, 'signals.complexity.options')).toBe('decision');
    expect(nodeIdForIssuePath(draft, 'stickiness.ttl_seconds')).toBe('request');
    expect(nodeIdForIssuePath(draft, 'rules.9.when')).toBeNull();
    expect(nodeIdForIssuePath(draft, '')).toBeNull();

    expect(
      countIssuesByNode(draft, [
        { path: 'rules.0.id', message: '' },
        { path: 'rules.0.when', message: '' },
        { path: 'default.models', message: '' }
      ])
    ).toEqual({ 'rule-r0': 2, default: 1 });
  });
});

describe('editing helpers', () => {
  it('formats rule ids as kebab-case while typing', () => {
    expect(toRuleId('Long Context!')).toBe('long-context-');
    expect(toRuleId('--a__b')).toBe('a-b');
    expect(toRuleId('UPPER')).toBe('upper');
  });

  it('picks unique rule ids', () => {
    expect(uniqueRuleId({ rules: [{ id: 'rule-1' }] })).toBe('rule-2');
    expect(uniqueRuleId({ rules: [{ id: 'rule-2' }, { id: 'x' }] })).toBe('rule-3');
  });

  it('creates rules routed to the first default model', () => {
    let draft = toDraft(live);
    let rule = createRule(draft);

    expect(rule.id).toBe('rule-3');
    expect(rule.models).toEqual([{ model: 'anthropic/claude-sonnet-4.5' }]);
  });

  it('computes weighted shares', () => {
    let models = [{ model: 'a', weight: 3 }, { model: 'b' }];

    expect(targetShare(models, 0)).toBe(75);
    expect(targetShare(models, 1)).toBe(25);
  });

  it('replaces a model everywhere', () => {
    let draft = toDraft(live);
    draft.default.models.push({ model: 'openai/gpt-5-mini' });
    replaceModelEverywhere(draft, 'openai/gpt-5-mini', 'google/gemini-2.5-flash');

    expect(getTargetModels(toDefinitionInput(draft))).toEqual([
      'anthropic/claude-opus-4.5',
      'google/gemini-2.5-flash',
      'anthropic/claude-haiku-4.5',
      'anthropic/claude-sonnet-4.5'
    ]);
  });

  it('appends conditions', () => {
    expect(appendCondition('true', 'request.has_images')).toBe('request.has_images');
    expect(appendCondition('a', 'b')).toBe('a && b');
    expect(appendCondition('a || c', 'b')).toBe('(a || c) && b');
  });

  it('offers snippets for signals and request fields', () => {
    let snippets = conditionSnippets(toDefinitionInput(toDraft(live)));

    expect(snippets.slice(0, 2)).toEqual([
      { label: 'complexity is simple', expression: "signals.complexity.choice == 'simple'" },
      { label: 'complexity is hard', expression: "signals.complexity.choice == 'hard'" }
    ]);
    expect(snippets.map(snippet => snippet.expression)).toContain('request.tool_count > 0');
  });

  it('summarizes routing', () => {
    expect(routingSummary(live)).toEqual({
      models: [
        'anthropic/claude-opus-4.5',
        'openai/gpt-5-mini',
        'anthropic/claude-haiku-4.5',
        'anthropic/claude-sonnet-4.5'
      ],
      rules: 2,
      decision: true
    });
    expect(routingSummary(null)).toEqual({ models: [], rules: 0, decision: false });
  });

  it('remaps rule positions onto the saved version', () => {
    let draft = toDraft(live);
    draft.rules.reverse();

    expect(
      remapPositionsToLive(draft, {
        'rule-r0': { x: 1, y: 1 },
        'rule-gone': { x: 2, y: 2 },
        request: { x: 3, y: 3 }
      })
    ).toEqual({ 'rule-r1': { x: 1, y: 1 }, request: { x: 3, y: 3 } });
  });
});
