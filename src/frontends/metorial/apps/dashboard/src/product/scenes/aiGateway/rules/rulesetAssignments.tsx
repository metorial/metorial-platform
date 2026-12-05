import { SubjectAvatar } from '@metorial/access-ui';
import { renderWithLoader } from '@metorial/data-hooks';
import {
  useAiGatewayAssignableGroups,
  useAiGatewayRulesetAssignments,
  useAssignAiGatewayRuleset,
  useUnassignAiGatewayRuleset
} from '@metorial/state';
import { Badge, type ComboboxItemData, Flex, Text } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiKey2Line } from '@remixicon/react';
import React from 'react';
import { AccessIconAvatar, AccessList, accessSubjectAvatar } from '../../accessList';
import {
  filterGatewayOptions,
  useGatewayConsumerOptions,
  useGatewayTokenOptions
} from '../common/entityOptions';

let assignmentPageSize = 100;

type SubjectKind = 'consumer_group' | 'consumer' | 'token';

type AssignOption = {
  kind: SubjectKind;
  id: string;
  name: string;
  managed?: boolean;
};

let useAssignOptions = (d: {
  instanceId: string;
  searchQuery?: string;
  assigned: Set<string>;
}) => {
  let groups = useAiGatewayAssignableGroups(d.instanceId, d.searchQuery?.trim() || undefined);
  let people = useGatewayConsumerOptions(d.instanceId, { search: d.searchQuery });
  let tokens = useGatewayTokenOptions(d.instanceId);

  let key = (kind: SubjectKind, id: string) => `${kind}:${id}`;
  let toItem = (
    option: AssignOption,
    description?: string
  ): ComboboxItemData<AssignOption> => ({
    id: key(option.kind, option.id),
    label: option.name,
    description,
    data: option
  });

  let groupItems = (groups.data?.items ?? [])
    .filter(group => !d.assigned.has(key('consumer_group', group.id)))
    .map(group =>
      toItem(
        { kind: 'consumer_group', id: group.id, name: group.name, managed: group.isManaged },
        group.portal.name
      )
    );

  let personItems = people.items
    .filter(person => !d.assigned.has(key('consumer', person.id)))
    .map(person =>
      toItem({ kind: 'consumer', id: person.id, name: person.label }, person.description)
    );

  let tokenItems = filterGatewayOptions(tokens.items, { search: d.searchQuery })
    .filter(token => !d.assigned.has(key('token', token.id)))
    .map(token =>
      toItem({ kind: 'token', id: token.id, name: token.label }, token.description)
    );

  return {
    items: [
      ...(groupItems.length ? [{ label: 'Groups', items: groupItems }] : []),
      ...(personItems.length ? [{ label: 'People', items: personItems }] : []),
      ...(tokenItems.length ? [{ label: 'Tokens', items: tokenItems }] : [])
    ],
    isLoading: groups.isLoading || people.isLoading || tokens.isLoading,
    empty: d.searchQuery ? 'No matching groups, people or tokens.' : 'Nothing left to assign.'
  };
};

let AssignOptionItem = ({ item }: { item: ComboboxItemData<AssignOption> }) => (
  <Flex align="center" gap={10}>
    {item.data &&
      (item.data.kind == 'token' ? (
        <RiKey2Line size={18} />
      ) : (
        <SubjectAvatar
          kind={item.data.kind == 'consumer' ? 'person' : 'group'}
          id={item.data.id}
          name={item.data.name}
          size={24}
        />
      ))}
    <Flex direction="column">
      <Flex align="center" gap={6}>
        <Text size="2">{item.label}</Text>
        {item.data?.managed && (
          <Badge color="blue" size="1">
            Synced from SSO
          </Badge>
        )}
      </Flex>
      {item.description && (
        <Text size="1" color="gray600">
          {item.description}
        </Text>
      )}
    </Flex>
  </Flex>
);

let subjectPills: Record<SubjectKind, string | undefined> = {
  consumer_group: 'Access Group',
  consumer: undefined,
  token: 'Token'
};

let subjectDescriptions: Record<SubjectKind, string> = {
  consumer_group: 'Everyone in this group',
  consumer: 'Person',
  token: 'Gateway token'
};

let assignmentLevels = [
  { id: 'assigned', label: 'Assigned' },
  { id: 'none', label: 'Remove' }
];

let subjectAvatar = (kind: SubjectKind, id: string, name: string) =>
  kind == 'token' ? (
    <AccessIconAvatar>
      <RiKey2Line />
    </AccessIconAvatar>
  ) : (
    accessSubjectAvatar({ kind: kind == 'consumer' ? 'person' : 'group', id, name })
  );

export let RulesetAssignments = ({
  instanceId,
  rulesetId,
  canWrite
}: {
  instanceId: string;
  rulesetId: string;
  canWrite: boolean;
}) => {
  let assignments = useAiGatewayRulesetAssignments(instanceId, {
    rulesetId,
    limit: assignmentPageSize
  });
  let assign = useAssignAiGatewayRuleset();
  let unassign = useUnassignAiGatewayRuleset();

  return renderWithLoader({ assignments })(({ assignments }) => {
    let items = assignments.data.items;
    let assigned = new Set(items.map(item => `${item.subject.kind}:${item.subject.id}`));

    return (
      <Box
        title="Assigned To"
        description="The groups, people and tokens these rules apply to."
        noPadding
      >
        <AccessList<AssignOption>
          addLabel="Assign to groups, people or tokens"
          addDisabled={assign.isLoading}
          canWrite={canWrite}
          provider={({ searchQuery }) =>
            useAssignOptions({ instanceId, searchQuery, assigned })
          }
          renderItem={item => <AssignOptionItem item={item} />}
          onAdd={option =>
            void assign.mutate({
              instanceId,
              rulesetId,
              subjects: [{ kind: option.kind, id: option.id }]
            })
          }
          rows={items.map(item => {
            let name = item.subject.name ?? item.subject.id;

            return {
              id: item.id,
              name,
              pill: subjectPills[item.subject.kind],
              description: subjectDescriptions[item.subject.kind],
              avatar: subjectAvatar(item.subject.kind, item.subject.id, name),
              level: 'assigned',
              busy: unassign.isLoading
            };
          })}
          levels={assignmentLevels}
          onLevelChange={(row, level) => {
            let item = items.find(entry => entry.id == row.id);
            if (!item || level != 'none') return;

            void unassign.mutate({
              instanceId,
              rulesetId,
              subjects: [{ kind: item.subject.kind, id: item.subject.id }]
            });
          }}
          emptyText="Not assigned yet, so these rules don't apply to anyone."
        />

        <div>
          <assign.RenderError />
          <unassign.RenderError />
        </div>
      </Box>
    );
  });
};
