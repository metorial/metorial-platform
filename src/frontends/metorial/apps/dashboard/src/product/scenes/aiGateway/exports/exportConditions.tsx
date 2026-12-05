import { useCurrentInstance } from '@metorial/state';
import { Button, MultiSelect, Select, theme } from '@metorial/ui';
import { RiAddLine, RiCloseLine } from '@remixicon/react';
import { useState } from 'react';
import styled from 'styled-components';
import {
  type GatewayEntityOptions,
  useGatewayConnectionOptions,
  useGatewayConsumerOptions,
  useGatewayModelOptions,
  useGatewayProviderOptions,
  useGatewayRuleOptions,
  useGatewayTokenOptions,
  useGatewayVirtualModelOptions
} from '../common/entityOptions';
import {
  gatewayLogStatuses,
  gatewaySources,
  type GatewayUsageFilter
} from '../common/filter/types';

type ConditionField =
  | 'model'
  | 'provider'
  | 'status'
  | 'source'
  | 'tokenId'
  | 'consumerId'
  | 'virtualModelId'
  | 'providerConnectionId'
  | 'ruleId';

let fieldOrder: ConditionField[] = [
  'model',
  'provider',
  'status',
  'source',
  'tokenId',
  'consumerId',
  'virtualModelId',
  'providerConnectionId',
  'ruleId'
];

let fieldLabels: Record<ConditionField, string> = {
  model: 'Model',
  provider: 'Provider',
  status: 'Status',
  source: 'Source',
  tokenId: 'Token',
  consumerId: 'Consumer',
  virtualModelId: 'Virtual Model',
  providerConnectionId: 'Connection',
  ruleId: 'Routing Rule'
};

let statusItems = gatewayLogStatuses.map(id => ({
  id,
  label: id.charAt(0).toUpperCase() + id.slice(1)
}));

let sourceItems = gatewaySources.map(id => ({
  id,
  label: id == 'api' ? 'API' : 'Playground'
}));

let Rows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

let Row = styled.div`
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr) 32px;
  gap: 8px;
  align-items: start;

  @media (max-width: 520px) {
    grid-template-columns: minmax(0, 1fr) 32px;

    > :nth-child(2) {
      grid-column: 1 / -1;
      order: 3;
    }
  }
`;

let RemoveButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  border: none;
  background: none;
  color: ${theme.colors.gray700};
  cursor: pointer;

  &:hover {
    color: ${theme.colors.gray900};
  }
`;

let OptionsPicker = ({
  options,
  value,
  onChange,
  placeholder,
  onSearchChange
}: {
  options: GatewayEntityOptions;
  value: string[];
  onChange: (value: string[]) => void;
  placeholder: string;
  onSearchChange?: (search: string) => void;
}) => (
  <MultiSelect
    size="2"
    label="Values"
    hideLabel
    placeholder={placeholder}
    searchable
    searchPlaceholder="Search…"
    value={value}
    onChange={onChange}
    items={options.items}
    isLoading={options.isLoading}
    onSearchChange={onSearchChange}
  />
);

type PickerProps = { value: string[]; onChange: (value: string[]) => void };

let ModelPicker = (p: PickerProps) => {
  let instance = useCurrentInstance();
  let [search, setSearch] = useState('');
  let options = useGatewayModelOptions(instance.data?.id, { search });
  return (
    <OptionsPicker
      {...p}
      options={options}
      placeholder="Any model"
      onSearchChange={setSearch}
    />
  );
};

let ConsumerPicker = (p: PickerProps) => {
  let instance = useCurrentInstance();
  let [search, setSearch] = useState('');
  let options = useGatewayConsumerOptions(instance.data?.id, { search });
  return (
    <OptionsPicker
      {...p}
      options={options}
      placeholder="Any consumer"
      onSearchChange={setSearch}
    />
  );
};

let ProviderPicker = (p: PickerProps) => {
  let instance = useCurrentInstance();
  return (
    <OptionsPicker
      {...p}
      options={useGatewayProviderOptions(instance.data?.id)}
      placeholder="Any provider"
    />
  );
};

let TokenPicker = (p: PickerProps) => {
  let instance = useCurrentInstance();
  return (
    <OptionsPicker
      {...p}
      options={useGatewayTokenOptions(instance.data?.id)}
      placeholder="Any token"
    />
  );
};

let VirtualModelPicker = (p: PickerProps) => {
  let instance = useCurrentInstance();
  return (
    <OptionsPicker
      {...p}
      options={useGatewayVirtualModelOptions(instance.data?.id)}
      placeholder="Any virtual model"
    />
  );
};

let ConnectionPicker = (p: PickerProps) => {
  let instance = useCurrentInstance();
  return (
    <OptionsPicker
      {...p}
      options={useGatewayConnectionOptions(instance.data?.id, { includeMetorial: true })}
      placeholder="Any connection"
    />
  );
};

let RulePicker = (p: PickerProps) => {
  let instance = useCurrentInstance();
  return (
    <OptionsPicker
      {...p}
      options={useGatewayRuleOptions(instance.data?.id)}
      placeholder="Any routing rule"
    />
  );
};

let ValuePicker = ({ field, ...p }: PickerProps & { field: ConditionField }) => {
  switch (field) {
    case 'model':
      return <ModelPicker {...p} />;
    case 'consumerId':
      return <ConsumerPicker {...p} />;
    case 'provider':
      return <ProviderPicker {...p} />;
    case 'tokenId':
      return <TokenPicker {...p} />;
    case 'virtualModelId':
      return <VirtualModelPicker {...p} />;
    case 'providerConnectionId':
      return <ConnectionPicker {...p} />;
    case 'ruleId':
      return <RulePicker {...p} />;
    case 'status':
      return (
        <OptionsPicker
          {...p}
          options={{ items: statusItems, isLoading: false }}
          placeholder="Any status"
        />
      );
    case 'source':
      return (
        <OptionsPicker
          {...p}
          options={{ items: sourceItems, isLoading: false }}
          placeholder="Any source"
        />
      );
  }
};

let valuesOf = (filter: GatewayUsageFilter, field: ConditionField) =>
  (filter[field] ?? []) as string[];

let initialRows = (filter: GatewayUsageFilter) => {
  let rows = fieldOrder.filter(field => valuesOf(filter, field).length > 0);
  return rows.length ? rows : [fieldOrder[0]!];
};

export let ExportConditions = ({
  value,
  onChange
}: {
  value: GatewayUsageFilter;
  onChange: (value: GatewayUsageFilter) => void;
}) => {
  let [rows, setRows] = useState<ConditionField[]>(() => initialRows(value));
  let unused = fieldOrder.filter(field => !rows.includes(field));

  let setValues = (field: ConditionField, values: string[]) => {
    let next = { ...value } as Record<string, unknown>;
    if (values.length) next[field] = values;
    else delete next[field];
    onChange(next as GatewayUsageFilter);
  };

  let changeField = (index: number, field: ConditionField) => {
    let previous = rows[index]!;
    setValues(previous, []);
    setRows(rows.map((row, i) => (i == index ? field : row)));
  };

  let remove = (index: number) => {
    setValues(rows[index]!, []);
    setRows(rows.filter((_, i) => i != index));
  };

  return (
    <Rows>
      {rows.map((field, index) => (
        <Row key={field}>
          <Select
            size="2"
            label="Field"
            hideLabel
            value={field}
            onChange={next => changeField(index, next as ConditionField)}
            items={fieldOrder.map(id => ({
              id,
              label: fieldLabels[id],
              disabled: id != field && rows.includes(id)
            }))}
          />
          <ValuePicker
            field={field}
            value={valuesOf(value, field)}
            onChange={values => setValues(field, values)}
          />
          <RemoveButton
            type="button"
            aria-label="Remove condition"
            onClick={() => remove(index)}
          >
            <RiCloseLine size={18} />
          </RemoveButton>
        </Row>
      ))}

      {unused.length ? (
        <div>
          <Button
            type="button"
            variant="outline"
            size="1"
            iconLeft={<RiAddLine />}
            onClick={() => setRows([...rows, unused[0]!])}
          >
            Add Condition
          </Button>
        </div>
      ) : null}
    </Rows>
  );
};
