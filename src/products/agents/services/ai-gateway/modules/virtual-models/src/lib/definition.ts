import { ServiceError } from '@lowerdeck/error';
import {
  virtualModelDefinitionSchema,
  virtualModelLimits,
  virtualModelSignalNamePattern,
  type VirtualModelDefinition
} from '@mtsrc/ai-gateway-spec';
import { invalidVirtualModelError } from './errors';

export let invalidDefinition = (message: string) =>
  new ServiceError(invalidVirtualModelError({ message }));

export type DefinitionIssue = { path: (string | number)[]; message: string };

export let shapeIssues = (input: unknown) => {
  let parsed = virtualModelDefinitionSchema.validate(input);
  if (parsed.success)
    return { definition: parsed.value as VirtualModelDefinition, issues: [] };

  return {
    definition: null,
    issues: parsed.errors.map((error): DefinitionIssue => ({
      path: error.path ?? [],
      message: error.message
    }))
  };
};

// Checks the schema can't express. Messages stand on their own, without the path.
export let semanticIssues = (definition: VirtualModelDefinition) => {
  let issues: DefinitionIssue[] = [];
  let signals = Object.entries(definition.signals ?? {});

  if (signals.length > virtualModelLimits.signals) {
    issues.push({
      path: ['signals'],
      message: `A virtual model can define at most ${virtualModelLimits.signals} signals.`
    });
  }

  for (let [name, signal] of signals) {
    if (!virtualModelSignalNamePattern.test(name)) {
      issues.push({
        path: ['signals', name],
        message: `Signal "${name}" must start with a letter and contain only lowercase letters, digits and underscores.`
      });
    }

    if (signal.type == 'choice') {
      let options = Object.keys(signal.options);
      if (options.length < 2 || options.length > virtualModelLimits.choiceOptions) {
        issues.push({
          path: ['signals', name, 'options'],
          message: `Signal "${name}" needs between 2 and ${virtualModelLimits.choiceOptions} options.`
        });
      }
    }
  }

  if (signals.length && !definition.decision) {
    issues.push({
      path: ['decision'],
      message: 'Signals need a decision model. Add a "decision" block.'
    });
  }

  let ruleIds = new Set<string>();
  definition.rules.forEach((rule, index) => {
    if (ruleIds.has(rule.id)) {
      issues.push({
        path: ['rules', index, 'id'],
        message: `Rule id "${rule.id}" is used more than once.`
      });
    }
    ruleIds.add(rule.id);
  });

  return issues;
};

export let parseDefinition = (input: unknown): VirtualModelDefinition => {
  let shape = shapeIssues(input);
  if (!shape.definition) {
    let first = shape.issues[0];
    throw invalidDefinition(
      first
        ? `${first.path.join('.') || 'definition'}: ${first.message}`
        : 'Invalid definition.'
    );
  }

  let [issue] = semanticIssues(shape.definition);
  if (issue) throw invalidDefinition(issue.message);

  return shape.definition;
};

export let definitionTargets = (definition: VirtualModelDefinition) => [
  ...new Set([
    ...definition.rules.flatMap(rule => rule.models.map(target => target.model)),
    ...definition.default.models.map(target => target.model)
  ])
];
