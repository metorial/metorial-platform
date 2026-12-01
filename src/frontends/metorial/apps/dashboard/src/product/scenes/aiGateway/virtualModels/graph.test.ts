import { describe, expect, it } from 'vitest';
import { toDraft, type DefinitionInput } from './definition';
import { buildGraph, graphLayout, rulesUsingModel } from './graph';

let definition: DefinitionInput = {
  decision: { model: 'clef-flash' },
  signals: { task: { type: 'boolean', instructions: 'Is it code?' } },
  rules: [
    { id: 'code', when: 'signals.task.value', models: [{ model: 'a/opus' }] },
    {
      id: 'split',
      when: 'true',
      models: [
        { model: 'b/mini', weight: 3 },
        { model: 'a/haiku', weight: 1 }
      ]
    }
  ],
  default: { models: [{ model: 'a/opus' }] }
};

describe('buildGraph', () => {
  it('lays out request, decision, the rule chain and distinct models', () => {
    let { nodes } = buildGraph(toDraft(definition), null, {}, { slug: 'smart-router' });

    expect(nodes.map(node => node.id)).toEqual([
      'request',
      'decision',
      'rule-r0',
      'rule-r1',
      'default',
      'model-a/opus',
      'model-b/mini',
      'model-a/haiku'
    ]);
    expect(nodes[0].data).toMatchObject({ kind: 'request', slug: 'smart-router' });
    expect(nodes[2].position).toEqual({ x: graphLayout.rulesX.withDecision, y: 0 });
    expect(nodes[4].position.y).toBe(2 * graphLayout.ruleGap);
    expect(nodes[5].data).toMatchObject({ kind: 'model', usedBy: 2 });
  });

  it('connects the chain with match, no-match and weighted edges', () => {
    let { edges } = buildGraph(toDraft(definition), null);
    let byId = Object.fromEntries(edges.map(edge => [edge.id, edge]));

    expect(byId['request-decision']).toMatchObject({ source: 'request', target: 'decision' });
    expect(byId['decision-first']).toMatchObject({ target: 'rule-r0', targetHandle: 'in' });
    expect(byId['next-rule-r0']).toMatchObject({ target: 'rule-r1', label: 'no match' });
    expect(byId['next-rule-r1']).toMatchObject({ target: 'default' });
    expect(byId['match-rule-r0-0']).toMatchObject({ target: 'model-a/opus', label: 'match' });
    expect(byId['match-rule-r1-0'].label).toBe('75%');
    expect(byId['match-rule-r1-1'].label).toBe('25%');
    expect(byId['match-default-0']).toMatchObject({ kind: 'default', label: undefined });
  });

  it('starts the chain at the request without a decision model', () => {
    let { nodes, edges } = buildGraph(
      toDraft({ rules: [], default: { models: [{ model: 'a/opus' }] } }),
      null
    );

    expect(nodes.map(node => node.id)).toEqual(['request', 'default', 'model-a/opus']);
    expect(nodes[1].position.x).toBe(graphLayout.rulesX.withoutDecision);
    expect(edges.map(edge => edge.id)).toEqual(['match-default-0', 'request-first']);
  });

  it('applies selection, saved positions and issue counts', () => {
    let { nodes } = buildGraph(
      toDraft(definition),
      'rule-r1',
      { 'rule-r1': { x: 5, y: 6 } },
      { issues: { 'rule-r1': 2 } }
    );
    let rule = nodes.find(node => node.id == 'rule-r1')!;

    expect(rule.position).toEqual({ x: 5, y: 6 });
    expect(rule.data).toMatchObject({ selected: true, issues: 2, index: 2 });
    expect(nodes.find(node => node.id == 'rule-r0')!.data.selected).toBe(false);
  });

  it('skips targets without a model', () => {
    let { nodes, edges } = buildGraph(
      toDraft({ rules: [], default: { models: [{ model: '' }] } }),
      null
    );

    expect(nodes.some(node => node.type == 'model')).toBe(false);
    expect(edges.some(edge => edge.kind == 'default')).toBe(false);
  });

  it('lists the rules that use a model', () => {
    expect(rulesUsingModel(toDraft(definition), 'a/opus').map(item => item.id)).toEqual([
      'rule-r0',
      'default'
    ]);
  });
});
