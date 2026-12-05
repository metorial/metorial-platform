import { ServiceError } from '@lowerdeck/error';
import type {
  ForcedSignal,
  ForcedSignals,
  SignalValue,
  SignalValues,
  VirtualModelDefinition,
  VirtualModelSignal
} from '@mtsrc/ai-gateway-spec';
import { invalidForcedSignalsError } from './errors';

let levelName = (level: string) => level.split(':')[0]!.trim();

let scoreLevelIndex = (levels: string[], level: number | string) => {
  if (typeof level == 'number') return level < levels.length ? level : -1;

  let wanted = level.trim().toLowerCase();
  return levels.findIndex(
    candidate =>
      candidate.trim().toLowerCase() == wanted || levelName(candidate).toLowerCase() == wanted
  );
};

let forcedValue = (d: {
  name: string;
  signal: VirtualModelSignal;
  forced: ForcedSignal;
}): SignalValue | string => {
  let { name, signal, forced } = d;

  if (signal.type != forced.type) {
    return `The signal "${name}" is a ${signal.type} signal, but a ${forced.type} value was forced.`;
  }

  if (forced.type == 'boolean') {
    return { type: 'boolean', value: forced.value, probability: 1 };
  }

  if (forced.type == 'choice' && signal.type == 'choice') {
    let options = Object.keys(signal.options);
    if (!options.includes(forced.choice)) {
      return `The signal "${name}" has no option "${forced.choice}". Options: ${options.join(', ')}.`;
    }

    return {
      type: 'choice',
      choice: forced.choice,
      probability: 1,
      confidence: 1,
      probabilities: Object.fromEntries(
        options.map(option => [option, option == forced.choice ? 1 : 0])
      )
    };
  }

  if (forced.type == 'score' && signal.type == 'score') {
    let level = scoreLevelIndex(signal.levels, forced.level);
    if (level < 0) {
      return `The signal "${name}" has no level "${forced.level}". It has ${signal.levels.length} levels, numbered from 0.`;
    }

    return {
      type: 'score',
      score: level,
      level,
      probability: 1,
      confidence: 1,
      probabilities: signal.levels.map((_, index) => (index == level ? 1 : 0))
    };
  }

  return `The signal "${name}" cannot be forced to this value.`;
};

export let resolveForcedSignals = (d: {
  definition: VirtualModelDefinition;
  forced: ForcedSignals | undefined;
}): SignalValues | null => {
  if (!d.forced || !Object.keys(d.forced).length) return null;

  let signals = d.definition.signals ?? {};
  let problems: string[] = [];
  let values: SignalValues = {};

  for (let [name, forced] of Object.entries(d.forced)) {
    let signal = signals[name];
    if (!signal) {
      problems.push(`The virtual model has no signal "${name}".`);
      continue;
    }

    let value = forcedValue({ name, signal, forced });
    if (typeof value == 'string') problems.push(value);
    else values[name] = value;
  }

  if (problems.length) {
    throw new ServiceError(invalidForcedSignalsError({ message: problems.join(' ') }));
  }

  return values;
};

export let coversAllSignals = (d: {
  definition: VirtualModelDefinition;
  values: SignalValues;
}) => Object.keys(d.definition.signals ?? {}).every(name => name in d.values);
