import { renderWithLoader, useForm } from '@metorial/data-hooks';
import { col, createDataList, EmptyValue, f } from '@metorial/data-list';
import { Paths } from '@metorial/frontend-config';
import { PageHeader } from '@metorial/layout';
import {
  aiGatewayRulesetsLoader,
  useAiGatewayRulesets,
  useCreateAiGatewayRuleset
} from '@metorial/state';
import { Badge, Button, Dialog, Input, showModal, Spacer, Text } from '@metorial/ui';
import { RiAddLine, RiListCheck3 } from '@remixicon/react';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { GatewayEmptyState } from '../common/emptyState';
import type { GatewayRuleset } from './rulesetConfig';
import {
  describeSection,
  hasEnforcedRules,
  type RulesetSection,
  rulesetSectionLabels,
  rulesetSections,
  setSections
} from './summary';

let rulesetPageSize = 100;

let Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

let sectionOptions = rulesetSections.map(section => ({
  id: section,
  label: rulesetSectionLabels[section]
}));

let assignmentOptions = [
  { id: 'assigned', label: 'Assigned' },
  { id: 'unassigned', label: 'Not Assigned' }
];

let enforcedOptions = [
  { id: 'yes', label: 'Has Enforced Rules' },
  { id: 'no', label: 'No Enforced Rules' }
];

export let rulesetHref = (
  ctx: ReturnType<typeof useInstanceContext>,
  rulesetId: string,
  ...subPages: string[]
) =>
  Paths.instance.aiGateway.ruleset(
    ctx.organization,
    ctx.project,
    ctx.instance,
    rulesetId,
    ...subPages
  );

export let showCreateRulesetDialog = (opts: {
  instanceId: string;
  onCreated: (rulesetId: string) => void;
}) =>
  showModal(({ dialogProps, close }) => {
    let create = useCreateAiGatewayRuleset();

    let form = useForm({
      initialValues: { name: '', description: '' },
      onSubmit: async values => {
        let [ruleset] = await create.mutate({
          instanceId: opts.instanceId,
          name: values.name.trim(),
          description: values.description.trim() || undefined
        });

        if (ruleset) {
          close();
          opts.onCreated(ruleset.id);
        }
      },
      schema: yup =>
        yup.object({
          name: yup.string().trim().required('Name is required').max(100)
        }) as any
    });

    return (
      <Dialog.Wrapper {...dialogProps} width={480}>
        <Dialog.Title>New Ruleset</Dialog.Title>
        <Dialog.Description>
          A ruleset adds rules for the groups, people and tokens you assign it to. It starts
          empty, so it does nothing until you add rules.
        </Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          <Input
            label="Name"
            placeholder="Engineering"
            required
            {...form.getFieldProps('name')}
          />
          <form.RenderError field="name" />

          <Spacer size={12} />

          <Input
            label="Description"
            placeholder="What this ruleset is for"
            {...form.getFieldProps('description')}
          />

          <create.RenderError />

          <Dialog.Actions>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isLoading}>
              Create Ruleset
            </Button>
          </Dialog.Actions>
        </form>
      </Dialog.Wrapper>
    );
  });

let matchesFilters = (
  ruleset: GatewayRuleset,
  filters: { sections?: string[]; assignment?: string[]; enforced?: string[] }
) => {
  let sections = setSections(ruleset);
  let assigned = ruleset.assignmentCount > 0 ? 'assigned' : 'unassigned';
  let enforced = hasEnforcedRules(ruleset.config) ? 'yes' : 'no';

  if (
    filters.sections?.length &&
    !filters.sections.some(s => sections.includes(s as RulesetSection))
  )
    return false;
  if (filters.assignment?.length && !filters.assignment.includes(assigned)) return false;
  if (filters.enforced?.length && !filters.enforced.includes(enforced)) return false;

  return true;
};

let sectionColumn = (section: RulesetSection) =>
  col.custom<GatewayRuleset>({
    id: section,
    header: rulesetSectionLabels[section],
    isDefault: false,
    render: ruleset =>
      setSections(ruleset).includes(section) ? (
        <Text size="2">{describeSection(ruleset, section)}</Text>
      ) : (
        <EmptyValue />
      )
  });

let RulesetsList = createDataList('ai-gateway-rulesets')
  .context(useInstanceContext)
  .filters(() => ({
    sections: f.select('sections', 'Overrides', sectionOptions),
    assignment: f.select('assignment', 'Assignment', assignmentOptions),
    enforced: f.select('enforced', 'Enforced', enforcedOptions)
  }))
  .search('Search rulesets')
  .items<GatewayRuleset>(
    ({ ctx, filters }) => {
      let rulesets = useAiGatewayRulesets(ctx.instanceId, { limit: rulesetPageSize });
      let items = (rulesets.data?.items ?? []).filter(ruleset =>
        matchesFilters(ruleset, filters)
      );

      return { items, isLoading: rulesets.isLoading, error: rulesets.error };
    },
    { searchFields: ruleset => [ruleset.name, ruleset.description, ruleset.id] }
  )
  .link((ruleset, _props, ctx) => rulesetHref(ctx, ruleset.id))
  .columns([
    col.name<GatewayRuleset>({ header: 'Ruleset', fallback: 'Ruleset' }),
    col.custom<GatewayRuleset>({
      id: 'overrides',
      header: 'Overrides',
      render: ruleset => {
        let sections = setSections(ruleset);

        return sections.length ? (
          <Chips>
            {sections.map(section => (
              <Badge key={section} color="gray" size="1">
                {rulesetSectionLabels[section]}
              </Badge>
            ))}
          </Chips>
        ) : (
          <EmptyValue>No rules yet</EmptyValue>
        );
      }
    }),
    col.count<GatewayRuleset>(
      'assignments',
      ruleset => ruleset.assignmentCount,
      'assignment',
      {
        header: 'Assigned To',
        zero: 'Not assigned'
      }
    ),
    col.custom<GatewayRuleset>({
      id: 'enforced',
      header: 'Enforced',
      render: ruleset =>
        hasEnforcedRules(ruleset.config) ? (
          <Badge color="purple" size="1">
            Enforced
          </Badge>
        ) : (
          <EmptyValue />
        )
    }),
    ...rulesetSections.map(sectionColumn),
    col.updatedAt<GatewayRuleset>(),
    col.createdAt<GatewayRuleset>({ isDefault: false }),
    col.id<GatewayRuleset>({ header: 'Ruleset ID', isDefault: false })
  ])
  .build();

export let GatewayRules = () => {
  let access = useGatewayAccess();
  let ctx = useInstanceContext();
  let navigate = useNavigate();
  let instanceId = access.instanceId;
  let anyRuleset = aiGatewayRulesetsLoader.use(instanceId ? { instanceId, limit: 1 } : null);

  let create = () =>
    instanceId &&
    showCreateRulesetDialog({
      instanceId,
      onCreated: rulesetId => navigate(rulesetHref(ctx, rulesetId))
    });

  let createButton = access.canWrite ? (
    <Button size="2" iconLeft={<RiAddLine />} onClick={create}>
      New Ruleset
    </Button>
  ) : undefined;

  return (
    <>
      <PageHeader
        title="Rules"
        description="Rulesets add rules for the groups, people and tokens they're assigned to."
        actions={createButton}
      />

      {renderWithLoader({ anyRuleset })(({ anyRuleset }) =>
        anyRuleset.data.items.length ? (
          <RulesetsList
            emptyState={{
              initial: 'No rulesets yet.',
              filtered: 'No rulesets match these filters.',
              search: 'No rulesets match this search.'
            }}
          />
        ) : (
          <GatewayEmptyState
            icon={<RiListCheck3 />}
            eyebrow="Rules"
            title="Create your first ruleset"
            description="Give a team, a person or a token their own rules."
            actions={createButton}
          />
        )
      )}
    </>
  );
};
