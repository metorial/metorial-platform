import { useUpdateAiGatewayModelAccessPolicy } from '@metorial/state';
import { confirm, OptionToggle, Text, theme } from '@metorial/ui';
import { RiCpuLine, RiServerLine } from '@remixicon/react';
import styled from 'styled-components';
import {
  describeDefault,
  type ModelAccessEffect,
  type ModelAccessOwner,
  type ModelAccessPolicy
} from './lib';

let Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;

  @media (max-width: 800px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

let Card = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  box-shadow: ${theme.shadows.small};
`;

let CardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
`;

let Icon = styled.span`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: ${theme.colors.gray250};
  color: ${theme.colors.gray700};

  svg {
    width: 16px;
    height: 16px;
  }
`;

let defaultItems = [
  { id: 'allow', label: 'Allow All' },
  { id: 'block', label: 'Allow Listed Only' }
];

let inheritItem = { id: 'inherit', label: 'Inherit' };

let DefaultCard = ({
  kind,
  value,
  inheritable,
  canWrite,
  saving,
  onChange
}: {
  kind: 'model' | 'provider';
  value: ModelAccessEffect | null;
  inheritable: boolean;
  canWrite: boolean;
  saving: boolean;
  onChange: (value: ModelAccessEffect | null) => void;
}) => (
  <Card>
    <CardHeader>
      <Icon>{kind == 'model' ? <RiCpuLine /> : <RiServerLine />}</Icon>
      <div>
        <Text size="2" weight="strong">
          {kind == 'model' ? 'Models' : 'Providers'}
        </Text>
        <Text size="2" color="gray600">
          {value
            ? describeDefault(kind, value)
            : 'Not set here. Follows the rulesets further down the chain.'}
        </Text>
      </div>
    </CardHeader>

    <OptionToggle
      label={kind == 'model' ? 'Model Default' : 'Provider Default'}
      hideLabel
      fullWidth
      items={inheritable ? [inheritItem, ...defaultItems] : defaultItems}
      value={value ?? 'inherit'}
      disabled={!canWrite || saving}
      onChange={next =>
        next != (value ?? 'inherit') &&
        onChange(next == 'inherit' ? null : (next as ModelAccessEffect))
      }
    />
  </Card>
);

export let ModelAccessDefaults = ({
  instanceId,
  owner,
  policy,
  canWrite
}: {
  instanceId: string;
  owner: ModelAccessOwner;
  policy: ModelAccessPolicy;
  canWrite: boolean;
}) => {
  let update = useUpdateAiGatewayModelAccessPolicy();
  let subject =
    owner.scope == 'instance'
      ? 'this instance'
      : owner.scope == 'ruleset'
        ? 'this ruleset'
        : owner.scope == 'token'
          ? 'this token'
          : 'this person';
  let inheritable = owner.scope != 'instance';

  let change = (
    field: 'modelDefault' | 'providerDefault',
    value: ModelAccessEffect | null
  ) => {
    let save = () => update.mutate({ instanceId, ...owner, [field]: value });
    if (value != 'block') return void save();

    let noun = field == 'modelDefault' ? 'models' : 'providers';

    confirm({
      title: `Allow Only Listed ${field == 'modelDefault' ? 'Models' : 'Providers'}`,
      description: `Requests with ${subject} can then only use ${noun} an allow rule names. Add allow rules first if you haven't yet, or requests start failing right away.`,
      confirmText: 'Switch to Allow List',
      onConfirm: async () => void (await save())
    });
  };

  return (
    <>
      <Grid>
        <DefaultCard
          kind="model"
          value={policy.modelDefault}
          inheritable={inheritable}
          canWrite={canWrite}
          saving={update.isLoading}
          onChange={value => change('modelDefault', value)}
        />
        <DefaultCard
          kind="provider"
          value={policy.providerDefault}
          inheritable={inheritable}
          canWrite={canWrite}
          saving={update.isLoading}
          onChange={value => change('providerDefault', value)}
        />
      </Grid>

      <update.RenderError />
    </>
  );
};
