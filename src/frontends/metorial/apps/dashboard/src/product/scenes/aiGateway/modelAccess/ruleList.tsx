import {
  col,
  createDataList,
  defineAction,
  deleteAction,
  type DataListEnrichResult,
  f
} from '@metorial/data-list';
import {
  useAiGatewayModelAccessRules,
  useDeleteAiGatewayModelAccessRules,
  useUpdateAiGatewayModelAccessRule
} from '@metorial/state';
import { Badge, Button } from '@metorial/ui';
import { RiAddLine, RiCheckLine, RiForbidLine, RiShieldLine } from '@remixicon/react';
import React from 'react';
import { GatewayEmptyState } from '../common/emptyState';
import { showAddModelAccessRulesDialog } from './addRulesDialog';
import {
  type ModelAccessEffect,
  type ModelAccessOwner,
  type ModelAccessPolicy,
  type ModelAccessRule,
  ownerFilter,
  targetKindPluralLabels,
  targetKinds
} from './lib';
import { TargetLabel } from './target';

type RuleListProps = {
  instanceId: string;
  owner: ModelAccessOwner;
  canWrite: boolean;
};

type RuleRow = ModelAccessRule & { canWrite: boolean };

let effectOptions = [
  { id: 'block', label: 'Block' },
  { id: 'allow', label: 'Allow' }
];

let kindOptions = targetKinds.map(kind => ({ id: kind, label: targetKindPluralLabels[kind] }));

let effectAction = (effect: ModelAccessEffect) =>
  defineAction<RuleRow, RuleListProps>({
    id: effect,
    label: effect == 'allow' ? 'Allow' : 'Block',
    icon: effect == 'allow' ? <RiCheckLine /> : <RiForbidLine />,
    row: true,
    bulk: true,
    hidden: rule => !rule.canWrite || rule.effect == effect,
    useRun: ({ props }) => {
      let update = useUpdateAiGatewayModelAccessRule();

      return async rule => {
        let [, error] = await update.mutate({
          instanceId: props.instanceId,
          ruleId: rule.id,
          effect
        });
        if (error) throw error;
      };
    }
  });

let RulesList = createDataList<RuleListProps>('ai-gateway-model-access-rules')
  .filters(() => ({
    effect: f.select('effect', 'Effect', effectOptions),
    targetKind: f.select('targetKind', 'Kind', kindOptions)
  }))
  .search('Search by slug or note')
  .paginated<ModelAccessRule>(({ props, filters, search }) =>
    useAiGatewayModelAccessRules(props.instanceId, {
      ...ownerFilter(props.owner),
      effect: filters.effect as ModelAccessEffect[] | undefined,
      targetKind: filters.targetKind as ModelAccessRule['target']['kind'][] | undefined,
      search: search || undefined
    })
  )
  .enrich<RuleRow>((items, { props }): DataListEnrichResult<RuleRow> => ({
    items: items.map(rule => ({ ...rule, canWrite: props.canWrite }))
  }))
  .columns([
    col.custom<RuleRow>({
      id: 'target',
      header: 'Target',
      render: rule => <TargetLabel target={rule.target} />
    }),
    col.custom<RuleRow>({
      id: 'effect',
      header: 'Effect',
      render: rule => (
        <Badge color={rule.effect == 'allow' ? 'green' : 'red'} size="1">
          {rule.effect == 'allow' ? 'Allow' : 'Block'}
        </Badge>
      )
    }),
    col.text<RuleRow>({ id: 'note', header: 'Note', get: rule => rule.note }),
    col.createdAt<RuleRow>({ isDefault: false }),
    col.updatedAt<RuleRow>({ isDefault: false }),
    col.id<RuleRow>({ header: 'Rule ID', isDefault: false })
  ])
  .itemActions([
    effectAction('allow'),
    effectAction('block'),
    deleteAction<RuleRow, RuleListProps>({
      noun: 'Rule',
      name: rule => rule.target.slug,
      hidden: rule => !rule.canWrite,
      useMutate: () => useDeleteAiGatewayModelAccessRules(),
      input: (rule, { props }) => ({ instanceId: props.instanceId, ruleIds: [rule.id] })
    })
  ])
  .build();

export let ModelAccessRuleList = ({
  instanceId,
  owner,
  policy,
  canWrite
}: RuleListProps & { policy: ModelAccessPolicy }) => {
  let defaultEffect: ModelAccessEffect =
    policy.modelDefault == 'block' || policy.providerDefault == 'block' ? 'allow' : 'block';

  let addRules = () => showAddModelAccessRulesDialog({ instanceId, owner, defaultEffect });

  let addButton = canWrite ? (
    <Button size="2" iconLeft={<RiAddLine />} onClick={addRules}>
      Add Rules
    </Button>
  ) : null;

  return (
    <RulesList
      instanceId={instanceId}
      owner={owner}
      canWrite={canWrite}
      headerActions={() => addButton}
      emptyState={{
        initial: () => (
          <GatewayEmptyState
            compact
            icon={<RiShieldLine />}
            eyebrow="Rules"
            title={owner.scope == 'instance' ? 'No rules yet' : 'No exceptions yet'}
            description={
              owner.scope == 'token'
                ? 'Block more models or providers for this token, or allow a subset of what the instance allows.'
                : 'Block models, families, labs or providers you never want used, or allow a short list and switch the defaults to allow listed only.'
            }
            actions={addButton}
          />
        ),
        filtered: 'No rules match these filters.',
        search: 'No rules match this search.'
      }}
    />
  );
};
