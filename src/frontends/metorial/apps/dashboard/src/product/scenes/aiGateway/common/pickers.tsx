import {
  organizationMemberLoader,
  useCurrentInstance,
  useCurrentOrganization
} from '@metorial/state';
import { Combobox, type ComboboxItemData } from '@metorial/ui';
import React from 'react';
import {
  filterGatewayOptions,
  type GatewayEntityOption,
  useGatewayConnectionOptions,
  useGatewayConsumerOptions,
  useGatewayMemberOptions,
  useGatewayModelOptions,
  useGatewayTokenOptions,
  useGatewayVirtualModelOptions
} from './entityOptions';

export type GatewayPickerItem = ComboboxItemData<GatewayEntityOption>;

export type GatewayPickerProps = {
  value: string | null;
  onChange: (value: string | null, item: GatewayPickerItem | null) => void;
  label?: string;
  hideLabel?: boolean;
  placeholder?: string;
  description?: React.ReactNode;
  error?: React.ReactNode;
  disabled?: boolean;
  required?: boolean;
  size?: '1' | '2' | '3' | '4' | '5';
  valueLabel?: string;
};

type InstancePickerProps = GatewayPickerProps & { instanceId?: string | null };

let toItem = (option: GatewayEntityOption): GatewayPickerItem => ({
  id: option.id,
  label: option.label,
  description: option.description,
  keywords: [option.slug, option.id].filter((value): value is string => !!value),
  data: option
});

let emptyMessage = (noun: string, search: string | undefined) =>
  search ? `No matching ${noun} found.` : `No ${noun} available.`;

let useInstanceId = (instanceId: string | null | undefined) => {
  let instance = useCurrentInstance();
  return instanceId === undefined ? instance.data?.id : instanceId;
};

let labelFor = (options: GatewayEntityOption[], value: string | null) =>
  value ? options.find(option => option.id == value)?.label : undefined;

let pickerProps = ({ value, onChange, valueLabel, ...rest }: GatewayPickerProps) => ({
  ...rest,
  value,
  onChange
});

export let ModelPicker = ({
  instanceId: instanceIdProp,
  includeVirtualModels = true,
  label = 'Model',
  placeholder = 'Search models',
  ...props
}: InstancePickerProps & { includeVirtualModels?: boolean }) => {
  let instanceId = useInstanceId(instanceIdProp);
  let virtualModels = useGatewayVirtualModelOptions(includeVirtualModels ? instanceId : null, {
    value: 'slug'
  });
  let selected = useGatewayModelOptions(instanceId, {
    slugs: props.value ? [props.value] : undefined
  });

  let valueLabel =
    props.valueLabel ??
    labelFor(virtualModels.items, props.value) ??
    labelFor(selected.items, props.value);

  return (
    <Combobox<GatewayEntityOption>
      {...pickerProps(props)}
      label={label}
      placeholder={placeholder}
      valueLabel={valueLabel}
      provider={({ searchQuery }) => {
        let models = useGatewayModelOptions(instanceId, { search: searchQuery });
        let matchingVirtualModels = filterGatewayOptions(virtualModels.items, {
          search: searchQuery
        });

        let groups = [
          ...(matchingVirtualModels.length
            ? [{ label: 'Virtual Models', items: matchingVirtualModels.map(toItem) }]
            : []),
          ...(models.items.length
            ? [{ label: 'Catalog', items: models.items.map(toItem) }]
            : [])
        ];

        return {
          items: groups,
          isLoading: models.isLoading || virtualModels.isLoading,
          empty: emptyMessage('models', searchQuery)
        };
      }}
    />
  );
};

export let TokenPicker = ({
  instanceId: instanceIdProp,
  label = 'Token',
  placeholder = 'Search tokens',
  ...props
}: InstancePickerProps) => {
  let instanceId = useInstanceId(instanceIdProp);
  let tokens = useGatewayTokenOptions(instanceId);

  return (
    <Combobox<GatewayEntityOption>
      {...pickerProps(props)}
      label={label}
      placeholder={placeholder}
      valueLabel={props.valueLabel ?? labelFor(tokens.items, props.value)}
      provider={({ searchQuery }) => ({
        items: filterGatewayOptions(tokens.items, { search: searchQuery }).map(toItem),
        isLoading: tokens.isLoading,
        empty: emptyMessage('tokens', searchQuery)
      })}
    />
  );
};

export let ConsumerPicker = ({
  instanceId: instanceIdProp,
  label = 'Consumer',
  placeholder = 'Search consumers',
  ...props
}: InstancePickerProps) => {
  let instanceId = useInstanceId(instanceIdProp);
  let selected = useGatewayConsumerOptions(props.value ? instanceId : null, {
    ids: props.value ? [props.value] : undefined
  });

  return (
    <Combobox<GatewayEntityOption>
      {...pickerProps(props)}
      label={label}
      placeholder={placeholder}
      valueLabel={props.valueLabel ?? labelFor(selected.items, props.value)}
      provider={({ searchQuery }) => {
        let consumers = useGatewayConsumerOptions(instanceId, { search: searchQuery });

        return {
          items: consumers.items.map(toItem),
          isLoading: consumers.isLoading,
          empty: emptyMessage('consumers', searchQuery)
        };
      }}
    />
  );
};

export let ConnectionPicker = ({
  instanceId: instanceIdProp,
  includeMetorial,
  provider,
  label = 'Connection',
  placeholder = 'Search connections',
  ...props
}: InstancePickerProps & { includeMetorial?: boolean; provider?: string }) => {
  let instanceId = useInstanceId(instanceIdProp);
  let connections = useGatewayConnectionOptions(instanceId, { includeMetorial, provider });

  return (
    <Combobox<GatewayEntityOption>
      {...pickerProps(props)}
      label={label}
      placeholder={placeholder}
      valueLabel={props.valueLabel ?? labelFor(connections.items, props.value)}
      provider={({ searchQuery }) => ({
        items: filterGatewayOptions(connections.items, { search: searchQuery }).map(toItem),
        isLoading: connections.isLoading,
        empty: emptyMessage('connections', searchQuery)
      })}
    />
  );
};

export let MemberPicker = ({
  organizationId: organizationIdProp,
  label = 'Member',
  placeholder = 'Search members',
  ...props
}: GatewayPickerProps & { organizationId?: string | null }) => {
  let organization = useCurrentOrganization();
  let organizationId =
    organizationIdProp === undefined ? organization.data?.id : organizationIdProp;
  let selected = organizationMemberLoader.use(
    organizationId && props.value
      ? { organizationId, organizationMemberId: props.value }
      : null
  );

  return (
    <Combobox<GatewayEntityOption>
      {...pickerProps(props)}
      label={label}
      placeholder={placeholder}
      valueLabel={props.valueLabel ?? selected.data?.actor.name}
      provider={({ searchQuery }) => {
        let members = useGatewayMemberOptions(organizationId, { search: searchQuery });

        return {
          items: members.items.map(toItem),
          isLoading: members.isLoading,
          empty: emptyMessage('members', searchQuery)
        };
      }}
    />
  );
};
