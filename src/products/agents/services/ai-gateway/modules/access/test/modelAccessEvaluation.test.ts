import type { RulesetTier } from '@mtsrc/ai-gateway-spec';
import { describe, expect, it } from 'vitest';
import {
  compileModelAccessPolicy,
  evaluateModelAccess,
  evaluateProviderAccess,
  evaluateVirtualModelAccess,
  type ModelAccessChainLink
} from '../src/lib/modelAccessEvaluation';

type Kind = 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';

let link = (d: {
  id: string;
  tier?: RulesetTier;
  modelDefault?: 'allow' | 'block' | null;
  providerDefault?: 'allow' | 'block' | null;
  rules?: [kind: Kind, slug: string, effect: 'allow' | 'block', enforced?: boolean][];
}): ModelAccessChainLink => ({
  ...compileModelAccessPolicy({
    id: `policy_${d.id}`,
    modelDefault: d.modelDefault ?? null,
    providerDefault: d.providerDefault ?? null,
    rules: (d.rules ?? []).map(([targetKind, targetSlug, effect, enforced], i) => ({
      id: `${d.id}_rule_${i}`,
      targetKind,
      targetSlug,
      effect,
      enforced: !!enforced
    }))
  }),
  rulesetId: d.id,
  tier: d.tier ?? 'global'
});

let sonnet = { slug: 'claude-sonnet-4-5', labSlug: 'anthropic', familySlug: 'claude-sonnet' };
let opus = { slug: 'claude-opus-4-5', labSlug: 'anthropic', familySlug: 'claude-opus' };
let gpt = { slug: 'gpt-5', labSlug: 'openai', familySlug: 'gpt-5' };

describe('evaluateModelAccess', () => {
  it('allows everything with no rulesets or defaults', () => {
    expect(evaluateModelAccess([], sonnet).allowed).toBe(true);
    expect(evaluateModelAccess([link({ id: 'global' })], sonnet).allowed).toBe(true);
  });

  it('uses the most specific rule within a ruleset', () => {
    let global = link({
      id: 'global',
      rules: [
        ['lab', 'anthropic', 'block'],
        ['model', 'claude-sonnet-4-5', 'allow']
      ]
    });

    expect(evaluateModelAccess([global], sonnet).allowed).toBe(true);
    expect(evaluateModelAccess([global], opus).allowed).toBe(false);
  });

  it('lets a closer ruleset grant an exception to a global block', () => {
    let global = link({
      id: 'global',
      modelDefault: 'block',
      rules: [['model', 'gpt-5', 'allow']]
    });
    let research = link({
      id: 'research',
      tier: 'group',
      rules: [['family', 'claude-opus', 'allow']]
    });

    let decision = evaluateModelAccess([research, global], opus);

    expect(decision.allowed).toBe(true);
    expect(decision.decidedBy?.rulesetId).toBe('research');
    expect(evaluateModelAccess([research, global], sonnet).allowed).toBe(false);
  });

  it('lets a closer block win over a further allow', () => {
    let global = link({ id: 'global', rules: [['model', 'gpt-5', 'allow']] });
    let contractors = link({
      id: 'contractors',
      tier: 'group',
      rules: [['lab', 'openai', 'block']]
    });

    let decision = evaluateModelAccess([contractors, global], gpt);

    expect(decision.allowed).toBe(false);
    expect(decision.blockedBy?.rulesetId).toBe('contractors');
    expect(decision.blockedBy?.rule?.kind).toBe('lab');
  });

  it('takes the default from the closest ruleset that sets one', () => {
    let global = link({ id: 'global', modelDefault: 'allow' });
    let locked = link({ id: 'locked', tier: 'consumer', modelDefault: 'block' });
    let silent = link({ id: 'silent', tier: 'token' });

    let decision = evaluateModelAccess([silent, locked, global], sonnet);

    expect(decision.allowed).toBe(false);
    expect(decision.decidedBy?.rulesetId).toBe('locked');
  });

  it('never lets an allow override an enforced block', () => {
    let global = link({ id: 'global', rules: [['lab', 'openai', 'block', true]] });
    let token = link({ id: 'custom', tier: 'token', rules: [['model', 'gpt-5', 'allow']] });

    let decision = evaluateModelAccess([token, global], gpt);

    expect(decision.allowed).toBe(false);
    expect(decision.enforced).toBe(true);
    expect(decision.blockedBy?.rulesetId).toBe('global');
  });

  it('honours enforced blocks from group rulesets too', () => {
    let eu = link({ id: 'eu', tier: 'group', rules: [['model', 'gpt-5', 'block', true]] });
    let person = link({ id: 'person', tier: 'consumer', rules: [['lab', 'openai', 'allow']] });

    expect(evaluateModelAccess([person, eu], gpt).allowed).toBe(false);
  });

  it('ignores enforced on allow rules', () => {
    let global = link({ id: 'global', rules: [['model', 'gpt-5', 'allow', true]] });
    let token = link({ id: 'custom', tier: 'token', rules: [['model', 'gpt-5', 'block']] });

    expect(evaluateModelAccess([token, global], gpt).allowed).toBe(false);
  });

  it('explains what every ruleset would say', () => {
    let global = link({ id: 'global', modelDefault: 'block' });
    let research = link({
      id: 'research',
      tier: 'group',
      rules: [['family', 'claude-opus', 'allow']]
    });

    let decision = evaluateModelAccess([research, global], opus);

    expect(decision.steps.map(step => [step.rulesetId, step.allowed])).toEqual([
      ['research', true],
      ['global', false]
    ]);
  });
});

describe('evaluateProviderAccess', () => {
  it('walks provider rules the same way', () => {
    let global = link({
      id: 'global',
      providerDefault: 'block',
      rules: [['provider', 'bedrock', 'allow']]
    });
    let research = link({
      id: 'research',
      tier: 'group',
      rules: [['provider', 'openrouter', 'allow']]
    });

    expect(evaluateProviderAccess([global], 'bedrock').allowed).toBe(true);
    expect(evaluateProviderAccess([global], 'openrouter').allowed).toBe(false);
    expect(evaluateProviderAccess([research, global], 'openrouter').allowed).toBe(true);
  });

  it('ignores model rules', () => {
    let modelsOnly = link({ id: 'global', rules: [['lab', 'anthropic', 'block']] });
    expect(evaluateProviderAccess([modelsOnly], 'bedrock').allowed).toBe(true);
  });
});

describe('evaluateVirtualModelAccess', () => {
  it('allows virtual models without a rule, whatever the model default', () => {
    let global = link({ id: 'global', modelDefault: 'block' });
    expect(evaluateVirtualModelAccess([global], 'support-bot').allowed).toBe(true);
  });

  it('applies virtual model rules closest first', () => {
    let global = link({ id: 'global', rules: [['virtual_model', 'support-bot', 'block']] });
    let support = link({
      id: 'support',
      tier: 'group',
      rules: [['virtual_model', 'support-bot', 'allow']]
    });

    expect(evaluateVirtualModelAccess([global], 'support-bot').allowed).toBe(false);
    expect(evaluateVirtualModelAccess([support, global], 'support-bot').allowed).toBe(true);
  });
});
