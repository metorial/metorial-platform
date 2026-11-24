import type { DashboardInstanceAiGatewayVirtualModelsTestDraftOutput } from '@metorial/dashboard-sdk';
import { useTestAiGatewayVirtualModelDraft } from '@metorial/state';
import { Badge, Button, Input } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiPlayLine } from '@remixicon/react';
import React, { useState } from 'react';
import { formatDurationMs, formatUsd } from '../common/format';
import { ModelChip } from '../common/modelChip';
import type { DefinitionInput } from './definition';
import { KeyValues, Mono, Note, Stack } from './editor/styles';

type Route = NonNullable<DashboardInstanceAiGatewayVirtualModelsTestDraftOutput['route']>;

let outcomeLabels: Record<Route['trace'][number]['outcome'], string> = {
  matched: 'Matched',
  not_matched: 'No match',
  error: 'Error',
  signals_unavailable: 'Signals unavailable'
};

let outcomeColors = {
  matched: 'green',
  not_matched: 'gray',
  error: 'red',
  signals_unavailable: 'orange'
} as const;

let skipReasons: Record<Route['skippedModels'][number]['reason'], string> = {
  image_input: 'no image input',
  audio_input: 'no audio input',
  file_input: 'no file input',
  context_window: 'context too small',
  tools: 'no tool support',
  unknown_model: 'unknown model',
  unavailable: 'unavailable'
};

let describeSignal = (
  signal: NonNullable<NonNullable<Route['decision']>['signals']>[string]
) => {
  if (signal.type == 'boolean') return signal.value ? 'yes' : 'no';
  if (signal.type == 'choice') return signal.choice;
  return `level ${signal.level}`;
};

export let routeReasonLabel = (route: Pick<Route, 'reason' | 'ruleId'>) => {
  if (route.reason == 'sticky') return 'Sticky session';
  if (route.reason == 'default') return 'Otherwise';
  return route.ruleId ?? 'Rule';
};

export let QuickTest = ({
  instanceId,
  slug,
  definition,
  disabled
}: {
  instanceId: string | null | undefined;
  slug: string;
  definition: DefinitionInput;
  disabled?: boolean;
}) => {
  let [prompt, setPrompt] = useState('Summarize this support ticket in one sentence.');
  let test = useTestAiGatewayVirtualModelDraft();
  let route = test.data?.route;

  let run = () => {
    if (!instanceId || !prompt.trim()) return;
    test.mutate({
      instanceId,
      definition,
      dialect: 'openai_chat',
      request: { model: slug, messages: [{ role: 'user', content: prompt }] }
    });
  };

  return (
    <Box
      title="Quick Test"
      description="Route one message through this draft. Nothing is sent to a model."
    >
      <Stack $gap={10}>
        <Input
          label="Message"
          hideLabel
          as="textarea"
          size="2"
          value={prompt}
          onChange={event => setPrompt(event.target.value)}
        />
        <div>
          <Button
            size="2"
            variant="outline"
            iconLeft={<RiPlayLine />}
            onClick={run}
            loading={test.isLoading}
            disabled={disabled || !prompt.trim()}
          >
            Route Message
          </Button>
        </div>
        <test.RenderError />
        {test.data && !route && <Note>This request would not be routed.</Note>}
        {route && (
          <KeyValues>
            <span>Route</span>
            <Mono>{routeReasonLabel(route)}</Mono>
            <span>Models</span>
            <Stack $gap={4}>
              {route.models.map(model => (
                <ModelChip key={model} slug={model} link={false} />
              ))}
            </Stack>
            {route.skippedModels.length > 0 && (
              <>
                <span>Skipped</span>
                <Stack $gap={4}>
                  {route.skippedModels.map(skipped => (
                    <span key={skipped.model}>
                      <Mono>{skipped.model}</Mono> · {skipReasons[skipped.reason]}
                    </span>
                  ))}
                </Stack>
              </>
            )}
            {route.decision && (
              <>
                <span>Decision</span>
                <span>
                  {route.decision.error
                    ? route.decision.error.message
                    : `${formatDurationMs(route.decision.latencyMs)} · ${formatUsd(route.decision.costUsd)}`}
                </span>
                {Object.entries(route.decision.signals ?? {}).map(([name, signal]) => (
                  <React.Fragment key={name}>
                    <Mono>{name}</Mono>
                    <span>{describeSignal(signal)}</span>
                  </React.Fragment>
                ))}
              </>
            )}
            {route.trace.length > 0 && (
              <>
                <span>Trace</span>
                <Stack $gap={4}>
                  {route.trace.map(step => (
                    <span key={step.ruleId} title={step.error ?? undefined}>
                      <Mono>{step.ruleId}</Mono>{' '}
                      <Badge color={outcomeColors[step.outcome]}>
                        {outcomeLabels[step.outcome]}
                      </Badge>
                    </span>
                  ))}
                </Stack>
              </>
            )}
          </KeyValues>
        )}
      </Stack>
    </Box>
  );
};
