import { renderWithLoader } from '@metorial/data-hooks';
import { col, createDataList, EmptyValue } from '@metorial/data-list';
import {
  aiGatewayLimitsLoader,
  refetchAiGatewayRulesets,
  useAiGatewayModelAccessPolicy,
  useAiGatewayModelAccessRules,
  useUpdateAiGatewayLimit,
  useUpdateAiGatewayModelAccessRule,
  useUpdateAiGatewayRuleset
} from '@metorial/state';
import { Button, Menu, type MenuItem, Switch, Text } from '@metorial/ui';
import { RiAddLine, RiListCheck3 } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { formatLimit, type GatewayLimit } from '../common/format';
import { GatewayEmptyState } from '../common/emptyState';
import { showAddModelAccessRulesDialog } from '../modelAccess/addRulesDialog';
import {
  type ModelAccessEffect,
  type ModelAccessOwner,
  type ModelAccessRule,
  targetKindLabels
} from '../modelAccess/lib';
import {
  showConfigRuleDialog,
  showModelDefaultDialog,
  showModelRuleDialog
} from './ruleDialogs';
import {
  areaLabels,
  type ConfigRuleKind,
  configRuleAreas,
  configRuleBody,
  configRuleKinds,
  configRuleLabels,
  configRuleValue,
  describeConfigRule
} from './ruleKinds';
import type { GatewayRuleset } from './rulesetConfig';
import { showRulesetLimitDialog } from './rulesetLimits';

let rulePageSize = 100;

type RuleRow = {
  id: string;
  title: string;
  details: string;
  enforced: boolean | null;
  canWrite: boolean;
  onEdit: () => void;
  onEnforcedChange: (enforced: boolean) => void;
};

type RulesListProps = { rows: RuleRow[] };

let Bar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

let RulesList = createDataList<RulesListProps>('ai-gateway-ruleset-rules', {
  customizable: false
})
  .items(({ props }) => ({ items: props.rows }))
  .columns([
    col.custom<RuleRow>({
      id: 'rule',
      header: 'Rule',
      render: row => (
        <Text size="2" weight="strong">
          {row.title}
        </Text>
      )
    }),
    col.custom<RuleRow>({
      id: 'details',
      header: 'Details',
      render: row =>
        row.details ? (
          <Text size="2" color="gray600">
            {row.details}
          </Text>
        ) : (
          <EmptyValue />
        )
    }),
    col.custom<RuleRow>({
      id: 'enforced',
      header: 'Enforced',
      interactive: true,
      render: row =>
        row.enforced === null ? (
          <EmptyValue />
        ) : (
          <Switch
            label="Enforced"
            hideLabel
            checked={row.enforced}
            disabled={!row.canWrite}
            onCheckedChange={row.onEnforcedChange}
          />
        )
    })
  ])
  .build();

let limitDetails = (limit: GatewayLimit) =>
  [
    limit.pool == 'shared' ? 'Shared by everyone' : 'Each person',
    limit.mode == 'monitor' ? 'Monitor only' : null
  ]
    .filter(Boolean)
    .join(' · ');

let defaultTitle = (field: 'modelDefault' | 'providerDefault', value: ModelAccessEffect) =>
  field == 'modelDefault'
    ? value == 'block'
      ? 'Only allowed models'
      : 'All models allowed'
    : value == 'block'
      ? 'Only allowed providers'
      : 'All providers allowed';

export let RulesetRulesTable = ({
  instanceId,
  ruleset,
  canWrite
}: {
  instanceId: string;
  ruleset: GatewayRuleset;
  canWrite: boolean;
}) => {
  let owner: ModelAccessOwner = { scope: 'ruleset', rulesetId: ruleset.id };
  let policy = useAiGatewayModelAccessPolicy(instanceId, owner);
  let modelRules = useAiGatewayModelAccessRules(instanceId, {
    rulesetId: ruleset.id,
    limit: rulePageSize
  });
  let limits = aiGatewayLimitsLoader.use({
    instanceId,
    rulesetId: ruleset.id,
    limit: rulePageSize,
    order: 'asc'
  });

  let updateRuleset = useUpdateAiGatewayRuleset();
  let updateLimit = useUpdateAiGatewayLimit();
  let updateModelRule = useUpdateAiGatewayModelAccessRule();

  let setConfigKinds = configRuleKinds.filter(kind => !!configRuleValue(ruleset.config, kind));

  let addConfigRule = (kind: ConfigRuleKind) =>
    showConfigRuleDialog({ instanceId, ruleset, kind });

  let addDefault = (field: 'modelDefault' | 'providerDefault') =>
    showModelDefaultDialog({
      instanceId,
      rulesetId: ruleset.id,
      field,
      value: policy.data?.[field] ?? null
    });

  let configItems = (area: 'guardrails' | 'caching' | 'data'): MenuItem[] =>
    configRuleKinds
      .filter(kind => configRuleAreas[kind] == area)
      .map(kind => ({
        id: kind,
        label: configRuleLabels[kind],
        disabled: setConfigKinds.includes(kind),
        onClick: () => addConfigRule(kind)
      }));

  let menuItems: MenuItem[] = [
    {
      type: 'submenu',
      label: areaLabels.modelAccess,
      items: [
        {
          id: 'model-rule',
          label: 'Block or Allow Models',
          description: 'Models, families, labs or providers',
          onClick: () =>
            showAddModelAccessRulesDialog({ instanceId, owner, defaultEffect: 'block' })
        },
        {
          id: 'model-default',
          label: 'Default for Models',
          disabled: !!policy.data?.modelDefault,
          onClick: () => addDefault('modelDefault')
        },
        {
          id: 'provider-default',
          label: 'Default for Providers',
          disabled: !!policy.data?.providerDefault,
          onClick: () => addDefault('providerDefault')
        }
      ]
    },
    { type: 'submenu', label: areaLabels.guardrails, items: configItems('guardrails') },
    {
      id: 'limit',
      label: 'Limit',
      onClick: () => showRulesetLimitDialog({ instanceId, rulesetId: ruleset.id })
    },
    { type: 'submenu', label: areaLabels.caching, items: configItems('caching') },
    { type: 'submenu', label: areaLabels.data, items: configItems('data') }
  ];

  let addButton = canWrite ? (
    <Menu label="Add Rule" items={menuItems}>
      <Button size="2" iconLeft={<RiAddLine />}>
        Add Rule
      </Button>
    </Menu>
  ) : null;

  return renderWithLoader({ policy, limits })(({ policy, limits }) => {
    let rows: RuleRow[] = [];

    for (let field of ['modelDefault', 'providerDefault'] as const) {
      let value = policy.data[field];
      if (!value) continue;

      rows.push({
        id: field,
        title: defaultTitle(field, value),
        details: field == 'modelDefault' ? 'Default for models' : 'Default for providers',
        enforced: null,
        canWrite,
        onEdit: () => addDefault(field),
        onEnforcedChange: () => {}
      });
    }

    for (let rule of (modelRules.data?.items ?? []) as ModelAccessRule[]) {
      rows.push({
        id: rule.id,
        title: `${rule.effect == 'allow' ? 'Allow' : 'Block'} ${rule.target.slug}`,
        details: [targetKindLabels[rule.target.kind], rule.note].filter(Boolean).join(' · '),
        enforced: rule.enforced,
        canWrite,
        onEdit: () => showModelRuleDialog({ instanceId, rule }),
        onEnforcedChange: enforced =>
          void updateModelRule.mutate({ instanceId, ruleId: rule.id, enforced })
      });
    }

    let configRow = (kind: ConfigRuleKind) => {
      let value = configRuleValue(ruleset.config, kind)!;
      let { title, details } = describeConfigRule(kind, value);

      return {
        id: kind,
        title,
        details,
        enforced: !!value.enforced,
        canWrite,
        onEdit: () => addConfigRule(kind),
        onEnforcedChange: (enforced: boolean) =>
          void updateRuleset.mutate({
            instanceId,
            rulesetId: ruleset.id,
            config: configRuleBody(ruleset.config, kind, { ...value, enforced })
          })
      };
    };

    rows.push(
      ...setConfigKinds.filter(kind => configRuleAreas[kind] == 'guardrails').map(configRow)
    );

    for (let limit of limits.data.items as GatewayLimit[]) {
      rows.push({
        id: limit.id,
        title: formatLimit(limit),
        details: limitDetails(limit),
        enforced: limit.enforced,
        canWrite,
        onEdit: () => showRulesetLimitDialog({ instanceId, rulesetId: ruleset.id, limit }),
        onEnforcedChange: async enforced => {
          let [res] = await updateLimit.mutate({ instanceId, limitId: limit.id, enforced });
          if (res) refetchAiGatewayRulesets();
        }
      });
    }

    rows.push(
      ...setConfigKinds.filter(kind => configRuleAreas[kind] != 'guardrails').map(configRow)
    );

    if (!rows.length) {
      return (
        <GatewayEmptyState
          icon={<RiListCheck3 />}
          eyebrow="Rules"
          title="No rules yet"
          description="Add rules for the groups, people and tokens this ruleset is assigned to."
          actions={addButton}
        />
      );
    }

    return (
      <>
        <Bar>
          <Text size="3" weight="strong">
            {rows.length} {rows.length == 1 ? 'Rule' : 'Rules'}
          </Text>
          {addButton}
        </Bar>

        <RulesList rows={rows} onItemClick={row => canWrite && row.onEdit()} />

        <updateRuleset.RenderError />
        <updateLimit.RenderError />
        <updateModelRule.RenderError />
      </>
    );
  });
};
