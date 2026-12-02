import { renderWithLoader, useForm } from '@metorial/data-hooks';
import { useAiGatewayConfig } from '@metorial/state';
import { Callout } from '@metorial/ui';
import { PageHeader } from '@metorial/layout';
import { Box } from '@metorial/ui-product';
import { isEqual } from 'lodash';
import React from 'react';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import type { GatewayConfig } from '../settings/settingsForm';
import { SaveChangesButton } from '../settings/saveChangesButton';
import { GuardrailTesterButton } from './guardrailTester';
import {
  draftToPolicy,
  getPolicyDraftErrors,
  type GuardrailPolicyDraft,
  policyToDraft
} from './policy';
import { GuardrailPolicyEditor } from './policyEditor';
import { RecentGuardrailMatches } from './recentMatches';

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

let GuardrailsHeader = ({ actions }: { actions?: React.ReactNode }) => (
  <PageHeader
    title="Guardrails"
    description="Check prompts for personal data, secrets and terms you never want sent to a model. Every gateway token uses this policy unless it has its own."
    actions={actions}
  />
);

let GuardrailsForm = ({
  instanceId,
  config,
  canWrite
}: {
  instanceId: string;
  config: GatewayConfig;
  canWrite: boolean;
}) => {
  let update = useAiGatewayConfig(instanceId).useUpdateMutator();
  let initialValues = policyToDraft(config.settings.guardrails);
  let savedPolicy = draftToPolicy(initialValues);

  let form = useForm<GuardrailPolicyDraft, {}>({
    initialValues,
    updateInitialValues: true,
    onSubmit: async values => {
      await update.mutate({ settings: { guardrails: draftToPolicy(values) } });
    }
  });

  let draftPolicy = draftToPolicy(form.values);
  let dirty = !isEqual(draftPolicy, savedPolicy);
  let errors = getPolicyDraftErrors(form.values);

  return (
    <>
      <GuardrailsHeader
        actions={
          <GuardrailTesterButton
            instanceId={instanceId}
            policy={draftPolicy}
            description={
              dirty
                ? 'Matches highlight as you type, using the policy with your unsaved changes. Nothing is sent to a model or logged.'
                : 'Matches highlight as you type. Nothing is sent to a model or logged.'
            }
          />
        }
      />

      <Stack>
        {!canWrite ? (
          <Callout color="gray">
            You can view the policy, but changing it needs write access to the AI gateway.
          </Callout>
        ) : null}

        <RecentGuardrailMatches instanceId={instanceId} />

        <Box
          title="Policy"
          description="Applies to every token that doesn't have its own policy."
          noPadding
        >
          <GuardrailPolicyEditor
            value={form.values}
            disabled={!canWrite}
            bordered={false}
            onChange={values => form.setValues(values)}
          />
        </Box>
      </Stack>

      {canWrite ? (
        <SaveChangesButton
          dirty={dirty}
          canSave={!errors.length}
          saving={update.isLoading}
          saved={update.isSuccess}
          hint={errors[0]}
          label="Save Policy"
          onSave={() => void form.submitForm()}
          error={<update.RenderError />}
        />
      ) : null}
    </>
  );
};

export let GatewayGuardrails = () => {
  let access = useGatewayAccess();

  if (!access.config.data || !access.instanceId) {
    return (
      <>
        <GuardrailsHeader />
        {renderWithLoader({ config: access.config })(() => null)}
      </>
    );
  }

  return (
    <GuardrailsForm
      instanceId={access.instanceId}
      config={access.config.data}
      canWrite={access.canWrite}
    />
  );
};
