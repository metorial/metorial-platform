import { useEvaluateAiGatewayModelAccess } from '@metorial/state';
import { Badge, Button, Callout, Flex, Input, Text, theme } from '@metorial/ui';
import { RiPlayLine } from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import { type ModelAccessEvaluation, targetKindLabels } from './lib';
import { TargetIcon } from './target';

type Step = ModelAccessEvaluation['modelDecision']['steps'][number];

let tierLabels: Record<Step['tier'], string> = {
  global: 'Global',
  group: 'Group',
  consumer: 'Person',
  token: 'Token'
};

let Form = styled.form`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: end;
`;

let Panel = styled.div`
  border: 1px solid ${theme.colors.gray300};
  border-radius: 10px;
  overflow: hidden;
`;

let PanelRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;

  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let Name = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`;

let describeStep = (step: Step) =>
  step.rule
    ? `${tierLabels[step.tier]}: ${step.rule.effect == 'allow' ? 'allowed' : 'blocked'} by ${targetKindLabels[step.rule.target.kind].toLowerCase()} rule ${step.rule.target.slug}`
    : `${tierLabels[step.tier]}: no rule matches, default is ${step.default == 'allow' ? 'allow all' : 'allow listed only'}`;

let Verdict = ({ allowed }: { allowed: boolean }) => (
  <Badge color={allowed ? 'green' : 'red'} size="1">
    {allowed ? 'Allowed' : 'Blocked'}
  </Badge>
);

let Steps = ({ steps }: { steps: Step[] }) =>
  steps.length ? (
    <Flex direction="column" gap={2}>
      {steps.map(step => (
        <Text key={step.policyId} size="1" color={step.allowed ? 'gray600' : 'red700'}>
          {describeStep(step)}
        </Text>
      ))}
    </Flex>
  ) : (
    <Text size="1" color="gray600">
      No restrictions apply.
    </Text>
  );

let EvaluationResult = ({ evaluation }: { evaluation: ModelAccessEvaluation }) => {
  let allowedProviders = evaluation.providers.filter(provider => provider.allowed);

  return (
    <Flex direction="column" gap={12}>
      <Callout color={evaluation.allowed ? 'green' : 'red'}>
        {evaluation.allowed ? (
          <>
            <strong>{evaluation.model.name}</strong> can be used with this token through{' '}
            {allowedProviders.length} of {evaluation.providers.length}{' '}
            {evaluation.providers.length == 1 ? 'provider' : 'providers'}.
          </>
        ) : !evaluation.modelDecision.allowed ? (
          <>
            <strong>{evaluation.model.name}</strong> is blocked for this token. Requests fail
            with <code>model_blocked</code>.
          </>
        ) : (
          <>
            <strong>{evaluation.model.name}</strong> is allowed, but no allowed provider serves
            it. Requests fail with <code>provider_blocked</code>.
          </>
        )}
      </Callout>

      <Panel>
        <PanelRow>
          <Name>
            <TargetIcon target={{ kind: 'model', slug: evaluation.model.slug }} />
            <div>
              <Text size="2" weight="medium">
                Model
              </Text>
              <Steps steps={evaluation.modelDecision.steps} />
            </div>
          </Name>
          <Verdict allowed={evaluation.modelDecision.allowed} />
        </PanelRow>

        {evaluation.providers.map(provider => (
          <PanelRow key={provider.slug}>
            <Name>
              <TargetIcon target={{ kind: 'provider', slug: provider.slug }} />
              <div>
                <Text size="2" weight="medium">
                  {provider.name}
                </Text>
                <Steps steps={provider.steps} />
              </div>
            </Name>
            <Verdict allowed={provider.allowed} />
          </PanelRow>
        ))}
      </Panel>
    </Flex>
  );
};

export let ModelAccessTester = ({
  instanceId,
  tokenId
}: {
  instanceId: string;
  tokenId: string;
}) => {
  let evaluate = useEvaluateAiGatewayModelAccess();
  let [model, setModel] = useState('');

  let run = () => {
    if (model.trim()) void evaluate.mutate({ instanceId, tokenId, model: model.trim() });
  };

  return (
    <Flex direction="column" gap={12}>
      <Form
        onSubmit={event => {
          event.preventDefault();
          run();
        }}
      >
        <Input
          label="Model"
          size="2"
          placeholder="openai/gpt-4o"
          value={model}
          onChange={event => setModel(event.target.value)}
        />
        <Button
          type="submit"
          size="2"
          variant="outline"
          iconLeft={<RiPlayLine />}
          disabled={!model.trim()}
          loading={evaluate.isLoading}
        >
          Check
        </Button>
      </Form>

      <evaluate.RenderError />

      {evaluate.data && !evaluate.isLoading && !evaluate.error && (
        <EvaluationResult evaluation={evaluate.data} />
      )}
    </Flex>
  );
};
