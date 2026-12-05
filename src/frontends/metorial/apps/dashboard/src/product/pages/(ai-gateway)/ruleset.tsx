import { renderWithLoader, useForm } from '@metorial/data-hooks';
import { DetailsLayout, DetailsSettingsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import {
  useAiGatewayRuleset,
  useDeleteAiGatewayRuleset,
  useUpdateAiGatewayRuleset
} from '@metorial/state';
import { Box } from '@metorial/ui-product';
import { Button, Callout, confirm, Input, Spacer } from '@metorial/ui';
import { RiListCheck3 } from '@remixicon/react';
import { useNavigate, useParams } from 'react-router-dom';
import { useInstanceContext } from '../../lib/dataList';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayStatusBanner } from '../../scenes/aiGateway/common/statusBanner';
import type { GatewayRuleset } from '../../scenes/aiGateway/rules/rulesetConfig';
import { RulesetAssignments } from '../../scenes/aiGateway/rules/rulesetAssignments';
import { RulesetRulesTable } from '../../scenes/aiGateway/rules/rulesTable';
import { rulesetHref } from '../../scenes/aiGateway/rules/rulesOverview';

let RulesetDetails = ({
  instanceId,
  ruleset,
  canWrite
}: {
  instanceId: string;
  ruleset: GatewayRuleset;
  canWrite: boolean;
}) => {
  let ctx = useInstanceContext();
  let navigate = useNavigate();
  let update = useUpdateAiGatewayRuleset();
  let remove = useDeleteAiGatewayRuleset();

  let form = useForm({
    initialValues: { name: ruleset.name ?? '', description: ruleset.description ?? '' },
    updateInitialValues: true,
    onSubmit: async values => {
      await update.mutate({
        instanceId,
        rulesetId: ruleset.id,
        name: values.name.trim(),
        description: values.description.trim() || null
      });
    },
    schema: yup =>
      yup.object({ name: yup.string().trim().required('Name is required').max(100) }) as any
  });

  return (
    <DetailsSettingsLayout>
      <Box
        title="Ruleset Settings"
        description="The name and description shown on the Rules page."
      >
        <form onSubmit={form.handleSubmit}>
          <Input label="Name" required disabled={!canWrite} {...form.getFieldProps('name')} />
          <form.RenderError field="name" />

          <Spacer size={12} />

          <Input
            label="Description"
            disabled={!canWrite}
            {...form.getFieldProps('description')}
          />

          {canWrite && (
            <>
              <Spacer size={14} />
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <Button
                  type="button"
                  size="2"
                  variant="ghost"
                  color="red"
                  loading={remove.isLoading}
                  onClick={() =>
                    confirm({
                      title: `Delete ${ruleset.name}?`,
                      description: ruleset.assignmentCount
                        ? `Its rules stop applying to the ${ruleset.assignmentCount} groups, people and tokens it is assigned to. This can't be undone.`
                        : "This can't be undone.",
                      confirmText: 'Delete Ruleset',
                      onConfirm: async () => {
                        let [res] = await remove.mutate({ instanceId, rulesetId: ruleset.id });
                        if (res) {
                          navigate(
                            Paths.instance.aiGateway.rules(
                              ctx.organization,
                              ctx.project,
                              ctx.instance
                            )
                          );
                        }
                      }
                    })
                  }
                >
                  Delete Ruleset
                </Button>
                <Button
                  type="submit"
                  size="2"
                  loading={update.isLoading}
                  success={update.isSuccess}
                >
                  Save
                </Button>
              </div>
              <update.RenderError />
              <remove.RenderError />
            </>
          )}
        </form>
      </Box>
    </DetailsSettingsLayout>
  );
};

export let AiGatewayRulesetPage = () => {
  let ctx = useInstanceContext();
  let access = useGatewayAccess();
  let { rulesetId, tab } = useParams();
  let ruleset = useAiGatewayRuleset(access.instanceId, rulesetId);
  let data = ruleset.data;

  return (
    <DetailsLayout
      entity={data ? { id: data.id, name: data.name ?? 'Ruleset' } : null}
      icon={<RiListCheck3 />}
      breadcrumbs={[
        {
          label: 'Rules',
          to: Paths.instance.aiGateway.rules(ctx.organization, ctx.project, ctx.instance)
        },
        { label: data?.name ?? undefined, to: rulesetHref(ctx, rulesetId!) }
      ]}
      tabs={[
        { label: 'Overview', to: rulesetHref(ctx, rulesetId!) },
        { label: 'Assignments', to: rulesetHref(ctx, rulesetId!, 'assignments') },
        { label: 'Settings', to: rulesetHref(ctx, rulesetId!, 'settings') }
      ]}
    >
      <GatewayStatusBanner config={access.config.data} />

      {!access.canWrite && access.scopes.data && (
        <Callout color="gray">
          You can view this ruleset, but changing it needs write access to the AI gateway.
        </Callout>
      )}

      {renderWithLoader({ ruleset })(({ ruleset }) =>
        tab == 'assignments' ? (
          <RulesetAssignments
            instanceId={access.instanceId!}
            rulesetId={ruleset.data.id}
            canWrite={access.canWrite}
          />
        ) : tab == 'settings' ? (
          <RulesetDetails
            instanceId={access.instanceId!}
            ruleset={ruleset.data}
            canWrite={access.canWrite}
          />
        ) : (
          <RulesetRulesTable
            instanceId={access.instanceId!}
            ruleset={ruleset.data}
            canWrite={access.canWrite}
          />
        )
      )}
    </DetailsLayout>
  );
};
