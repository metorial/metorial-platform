import { describe, expect, it } from 'vitest';
import { allVirtualModelTemplates } from '../src/definitions/templates';
import { compileDefinition } from '../src/lib/cel';
import { definitionTargets, parseDefinition } from '../src/lib/definition';
import { virtualModelTemplate } from '../src/lib/definitions/template';
import { firstFreeSlug, slugFromName } from '../src/lib/slug';

let template = (suggestedModels: string[]) => ({
  slug: 'single',
  name: 'Single',
  description: 'One model.',
  parameters: [{ key: 'main', name: 'Main', description: 'The model.', suggestedModels }],
  usesDecisionModel: false,
  build: (models: Record<string, string>) => ({
    rules: [],
    default: { models: [{ model: models.main! }] }
  })
});

describe('virtual model templates', () => {
  for (let template of allVirtualModelTemplates) {
    it(`${template.slug} builds a valid definition from its parameters`, () => {
      let models = Object.fromEntries(
        template.parameters.map(parameter => [parameter.key, `lab/${parameter.key}`])
      );

      let definition = parseDefinition(template.build(models));

      expect(() => compileDefinition(definition)).not.toThrow();
      expect(definitionTargets(definition).sort()).toEqual(Object.values(models).sort());
    });

    it(`${template.slug} builds a valid definition from its suggestions`, () => {
      let models = Object.fromEntries(
        template.parameters.map(parameter => [parameter.key, parameter.suggestedModels[0]!])
      );

      expect(() => compileDefinition(parseDefinition(template.build(models)))).not.toThrow();
    });
  }

  it('rejects a parameter without suggestions', () => {
    expect(() => virtualModelTemplate(template([]))).toThrow(/at least one suggested model/);
  });

  it('rejects a suggestion that is not a catalog slug', () => {
    expect(() => virtualModelTemplate(template(['GPT 5']))).toThrow(
      /not a catalog model slug/
    );
    expect(() => virtualModelTemplate(template(['openai/gpt-5.5']))).not.toThrow();
  });
});

describe('virtual model slugs', () => {
  it('derives a slug from the name', () => {
    expect(slugFromName('Support Router')).toBe('support-router');
    expect(slugFromName('!!!')).toBe('virtual-model');
  });

  it('picks the first free suffix', () => {
    expect(firstFreeSlug('router', new Set())).toBe('router');
    expect(firstFreeSlug('router', new Set(['router', 'router-2']))).toBe('router-3');
  });
});
