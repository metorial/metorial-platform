import type {
  DashboardInstanceAiGatewayPlaygroundSessionsCreateBody,
  DashboardInstanceAiGatewayVirtualModelsTestOutput
} from '@metorial/dashboard-sdk';
import type { DefinitionInput, SignalInput } from '../virtualModels/definition';

export type ForcedSignals = NonNullable<
  DashboardInstanceAiGatewayPlaygroundSessionsCreateBody['forcedSignals']
>;

export type VirtualModelTestResult = DashboardInstanceAiGatewayVirtualModelsTestOutput;

export type TestRoute = NonNullable<VirtualModelTestResult['route']>;

export type TestSignalValue = NonNullable<
  NonNullable<TestRoute['decision']>['signals']
>[string];

export let getSignalChoices = (signal: SignalInput) => {
  if (signal.type == 'boolean') return ['true', 'false'];
  if (signal.type == 'choice') return Object.keys(signal.options ?? {});
  return signal.levels ?? [];
};

export let toForcedSignals = (
  signals: DefinitionInput['signals'] | null | undefined,
  selections: Record<string, string>
): ForcedSignals | undefined => {
  let forced: ForcedSignals = {};

  for (let [name, value] of Object.entries(selections)) {
    let signal = signals?.[name];
    if (!signal || !value) continue;

    if (signal.type == 'boolean') forced[name] = { type: 'boolean', value: value == 'true' };
    else if (signal.type == 'choice') forced[name] = { type: 'choice', choice: value };
    else forced[name] = { type: 'score', level: value };
  }

  return Object.keys(forced).length ? forced : undefined;
};

export let findRouteTarget = (
  definition: DefinitionInput | null | undefined,
  ruleId: string | null
) => {
  if (!definition) return null;
  if (!ruleId) return definition.default;
  return definition.rules.find(rule => rule.id == ruleId) ?? null;
};

export let describeSignalValue = (value: TestSignalValue, signal?: SignalInput | null) => {
  if (value.type == 'boolean') return String(value.value);
  if (value.type == 'choice') return value.choice;

  let levels = signal?.type == 'score' ? signal.levels : null;
  return levels?.[value.level] ?? String(value.level);
};

export let signalConfidence = (value: TestSignalValue) =>
  value.type == 'boolean' ? value.probability : value.confidence;

export let traceOutcomeLabels: Record<TestRoute['trace'][number]['outcome'], string> = {
  matched: 'matched',
  not_matched: 'no match',
  error: 'condition failed to evaluate',
  signals_unavailable: 'signals unavailable'
};

export let skippedModelLabels: Record<TestRoute['skippedModels'][number]['reason'], string> = {
  image_input: "doesn't accept images",
  audio_input: "doesn't accept audio",
  file_input: "doesn't accept files",
  context_window: 'context window too small',
  tools: "doesn't support tools",
  unknown_model: 'unknown model',
  unavailable: 'unavailable'
};

export let sampleImageDataUrl =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

export let stubTool = {
  type: 'function' as const,
  function: {
    name: 'lookup_record',
    description: 'Looks up a record by id. A stub added by the Test tab.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id']
    }
  }
};
