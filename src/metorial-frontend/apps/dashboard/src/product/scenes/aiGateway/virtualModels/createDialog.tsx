import type { DashboardInstanceAiGatewayVirtualModelTemplatesListOutput } from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import {
  useAiGatewayVirtualModelTemplates,
  useCreateAiGatewayVirtualModel,
  useCreateAiGatewayVirtualModelFromTemplate
} from '@metorial/state';
import { Badge, Button, Dialog, Input, showModal, Spacer, Text, theme } from '@metorial/ui';
import { RiFileAddLine, RiGitMergeLine } from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import { LabLogo } from '../common/logos';
import { labSlugFromModel } from '../common/modelChip';
import { ConnectionPicker, ModelPicker } from '../common/pickers';
import { emptyDefinition, type VirtualModel } from './definition';
import { Mono, Stack } from './editor/styles';

export type VirtualModelTemplate =
  DashboardInstanceAiGatewayVirtualModelTemplatesListOutput['items'][number];

type DialogProps = { isOpen: boolean; onOpenChange: (isOpen: boolean) => void };

let blankTemplate = 'blank';

let slugPattern = /^[a-z0-9][a-z0-9._-]*$/;

export let toVirtualModelSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[^a-z0-9]+|-+$/g, '')
    .slice(0, 64);

let defaultNames: Record<string, string> = {
  'complexity-tiers': 'Smart Router',
  'task-specialists': 'Task Router',
  'long-context': 'Long Docs',
  'agent-loop': 'Agent Loop'
};

let PickGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
`;

let Pick = styled.button<{ $selected: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border: 1px solid ${p => (p.$selected ? theme.colors.blue900 : theme.colors.gray400)};
  border-radius: 10px;
  background: ${theme.colors.background};
  box-shadow: ${p => (p.$selected ? `0 0 0 3px ${theme.colors.blue300}` : 'none')};
  color: ${theme.colors.foreground};
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    border-color: ${p => (p.$selected ? theme.colors.blue900 : theme.colors.gray550)};
  }
`;

let PickHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: ${theme.colors.gray700};

  svg {
    width: 20px;
    height: 20px;
  }
`;

let Logos = styled.span`
  display: inline-flex;
  gap: 3px;
`;

export let TemplateBadge = ({ template }: { template: VirtualModelTemplate }) =>
  template.usesDecisionModel ? (
    <Badge color="purple" size="1">
      Decision Model
    </Badge>
  ) : (
    <Badge color="gray" size="1">
      Rules Only
    </Badge>
  );

export let TemplateLogos = ({ template }: { template: VirtualModelTemplate }) => (
  <Logos>
    {[...new Set(template.parameters.map(parameter => parameter.suggestedModel))].map(
      model => (
        <LabLogo key={model} lab={labSlugFromModel(model)} size={20} />
      )
    )}
  </Logos>
);

let CreateDialog = ({
  dialogProps,
  instanceId,
  initialTemplate,
  onCreated,
  close
}: {
  dialogProps: DialogProps;
  instanceId: string;
  initialTemplate?: string;
  onCreated: (virtualModel: VirtualModel) => void;
  close: () => void;
}) => {
  let templates = useAiGatewayVirtualModelTemplates(instanceId);
  let createBlank = useCreateAiGatewayVirtualModel();
  let createFromTemplate = useCreateAiGatewayVirtualModelFromTemplate();

  let [step, setStep] = useState<'pick' | 'details'>(initialTemplate ? 'details' : 'pick');
  let [picked, setPicked] = useState(initialTemplate ?? null);
  let [name, setName] = useState(defaultNames[initialTemplate ?? ''] ?? '');
  let [slug, setSlug] = useState('');
  let [parameters, setParameters] = useState<Record<string, string>>({});
  let [connectionId, setConnectionId] = useState('metorial');
  let [defaultModel, setDefaultModel] = useState<string | null>(null);
  let [submitted, setSubmitted] = useState(false);

  let items = templates.data?.items ?? [];
  let selection = picked ?? items[0]?.slug ?? blankTemplate;
  let template = items.find(item => item.slug == selection) ?? null;

  let resolvedSlug = slug || toVirtualModelSlug(name);
  let slugError =
    submitted && !slugPattern.test(resolvedSlug)
      ? 'Use lowercase letters, numbers, dots, dashes and underscores.'
      : undefined;
  let nameError = submitted && !name.trim() ? 'Name is required' : undefined;
  let modelError =
    submitted && !template && !defaultModel ? 'Pick a default model' : undefined;

  let parameterValue = (parameter: VirtualModelTemplate['parameters'][number]) =>
    parameters[parameter.key] ?? parameter.suggestedModel;

  let pick = (value: string) => {
    setPicked(value);
    if (!name || Object.values(defaultNames).includes(name)) {
      setName(defaultNames[value] ?? (value == blankTemplate ? 'My Router' : ''));
    }
    setParameters({});
  };

  let submit = async () => {
    setSubmitted(true);
    if (!name.trim() || !slugPattern.test(resolvedSlug)) return;

    if (template) {
      let [created] = await createFromTemplate.mutate({
        instanceId,
        template: template.slug,
        name: name.trim(),
        slug: resolvedSlug,
        parameters: Object.fromEntries(
          template.parameters.map(parameter => [parameter.key, parameterValue(parameter)])
        ),
        ...(template.usesDecisionModel && connectionId != 'metorial'
          ? { decisionConnectionId: connectionId }
          : {})
      });
      if (!created) return;

      close();
      return onCreated(created);
    }

    if (!defaultModel) return;

    let [created] = await createBlank.mutate({
      instanceId,
      name: name.trim(),
      slug: resolvedSlug,
      definition: emptyDefinition(defaultModel)
    });
    if (!created) return;

    close();
    onCreated(created);
  };

  let loading = createBlank.isLoading || createFromTemplate.isLoading;

  if (step == 'pick') {
    return (
      <Dialog.Wrapper {...dialogProps} width={640}>
        <Dialog.Title>Create Virtual Model</Dialog.Title>
        <Dialog.Description>
          Pick a starting point. You can change everything later.
        </Dialog.Description>

        {renderWithLoader({ templates })(({ templates }) => (
          <PickGrid>
            {templates.data.items.map(item => (
              <Pick
                key={item.slug}
                type="button"
                $selected={selection == item.slug}
                onClick={() => pick(item.slug)}
                onDoubleClick={() => {
                  pick(item.slug);
                  setStep('details');
                }}
              >
                <PickHead>
                  <RiGitMergeLine />
                  <TemplateBadge template={item} />
                </PickHead>
                <Text size="2" weight="strong">
                  {item.name}
                </Text>
                <Text size="1" color="gray600">
                  {item.description}
                </Text>
              </Pick>
            ))}
            <Pick
              type="button"
              $selected={selection == blankTemplate}
              onClick={() => pick(blankTemplate)}
              onDoubleClick={() => {
                pick(blankTemplate);
                setStep('details');
              }}
            >
              <PickHead>
                <RiFileAddLine />
              </PickHead>
              <Text size="2" weight="strong">
                Blank
              </Text>
              <Text size="1" color="gray600">
                One default model and no rules.
              </Text>
            </Pick>
          </PickGrid>
        ))}

        <Dialog.Actions>
          <Button variant="outline" size="2" onClick={close}>
            Cancel
          </Button>
          <Button
            size="2"
            onClick={() => {
              if (!picked) pick(selection);
              setStep('details');
            }}
          >
            Continue
          </Button>
        </Dialog.Actions>
      </Dialog.Wrapper>
    );
  }

  return (
    <Dialog.Wrapper {...dialogProps} width={520}>
      <Dialog.Title>Create Virtual Model</Dialog.Title>
      <Dialog.Description>From {template?.name ?? 'Blank'}</Dialog.Description>

      <Stack $gap={14}>
        <Input
          label="Name"
          autoFocus
          value={name}
          onChange={event => setName(event.target.value)}
          error={nameError}
        />
        <Input
          label="Model Name"
          description="Apps send this as the model in their requests. It can't be changed later."
          placeholder={toVirtualModelSlug(name) || 'smart-router'}
          value={slug}
          onChange={event => setSlug(event.target.value.toLowerCase())}
          error={slugError}
          style={{ fontFamily: 'monospace' }}
        />

        {template ? (
          <>
            {template.parameters.map(parameter => (
              <div key={parameter.key}>
                <ModelPicker
                  instanceId={instanceId}
                  includeVirtualModels={false}
                  label={parameter.name}
                  description={parameter.description}
                  value={parameterValue(parameter)}
                  onChange={value =>
                    setParameters(current => ({
                      ...current,
                      [parameter.key]: value ?? parameter.suggestedModel
                    }))
                  }
                />
                {!parameter.available && !parameters[parameter.key] && (
                  <Text size="1" color="orange900" style={{ marginTop: 4 }}>
                    <Mono>{parameter.suggestedModel}</Mono> isn't available on your
                    connections. Pick another model or add a connection.
                  </Text>
                )}
              </div>
            ))}
            {template.usesDecisionModel && (
              <ConnectionPicker
                instanceId={instanceId}
                includeMetorial
                label="Decision Model Connection"
                description="Where the decision model runs. Metorial runs it for you by default."
                value={connectionId}
                onChange={value => setConnectionId(value ?? 'metorial')}
              />
            )}
          </>
        ) : (
          <ModelPicker
            instanceId={instanceId}
            includeVirtualModels={false}
            label="Default Model"
            description="Every request goes here until you add rules."
            value={defaultModel}
            onChange={setDefaultModel}
            error={modelError}
          />
        )}
      </Stack>

      <Spacer height={8} />
      <createBlank.RenderError />
      <createFromTemplate.RenderError />

      <Dialog.Actions>
        {initialTemplate ? (
          <Button variant="outline" size="2" onClick={close} disabled={loading}>
            Cancel
          </Button>
        ) : (
          <Button
            variant="outline"
            size="2"
            onClick={() => setStep('pick')}
            disabled={loading}
          >
            Back
          </Button>
        )}
        <Button size="2" onClick={submit} loading={loading}>
          Create
        </Button>
      </Dialog.Actions>
    </Dialog.Wrapper>
  );
};

export let showCreateVirtualModelDialog = (opts: {
  instanceId: string;
  template?: string;
  onCreated: (virtualModel: VirtualModel) => void;
}) =>
  showModal(({ dialogProps, close }) => (
    <CreateDialog
      dialogProps={dialogProps}
      instanceId={opts.instanceId}
      initialTemplate={opts.template}
      onCreated={opts.onCreated}
      close={close}
    />
  ));
