import { renderWithLoader, useForm } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { useAiGatewayConfig } from '@metorial/state';
import { Button, Callout, Flex, Text } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiArrowRightLine } from '@remixicon/react';
import { isEqual } from 'lodash';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { UnsavedChangesBar } from '../settings/unsavedChangesBar';
import type { GatewayConfig } from '../settings/settingsForm';
import { GuardrailTester } from './guardrailTester';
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

let AppliesToBox = () => {
  let { organization, project, instance } = useInstanceContext();

  return (
    <Box title="Applies To" description="Every token uses this policy unless it has its own.">
      <Flex align="center" justify="space-between" gap={16} wrap="wrap">
        <Text size="2" color="gray600">
          To check only some tokens, turn every check off here and give those tokens a custom
          policy from their token panel.
        </Text>
        <Link to={Paths.instance.aiGateway.tokens(organization, project, instance)}>
          <Button type="button" variant="outline" size="2" iconRight={<RiArrowRightLine />}>
            View Tokens
          </Button>
        </Link>
      </Flex>
    </Box>
  );
};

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
      <Box
        title="Policy"
        description="Checks run on every prompt before it reaches the model. Responses can be checked too, but are only flagged."
      >
        <GuardrailPolicyEditor
          value={form.values}
          disabled={!canWrite}
          onChange={values => form.setValues(values)}
        />
      </Box>

      <GuardrailTester
        instanceId={instanceId}
        unsavedPolicy={draftPolicy}
        hasUnsavedChanges={dirty}
        hasSavedPolicy={!!savedPolicy}
      />

      {canWrite ? (
        <UnsavedChangesBar
          dirty={dirty}
          canSave={!errors.length}
          saving={update.isLoading}
          saved={update.isSuccess}
          message={errors.length ? errors[0] : undefined}
          onDiscard={() => form.resetForm({ values: initialValues })}
          onSave={() => void form.submitForm()}
          error={<update.RenderError />}
        />
      ) : null}
    </>
  );
};

export let GatewayGuardrails = () => {
  let access = useGatewayAccess();

  return renderWithLoader({ config: access.config })(({ config }) => (
    <Stack>
      {!access.canWrite ? (
        <Callout color="gray">
          You can view the policy, but changing it needs write access to the AI gateway.
        </Callout>
      ) : null}

      <RecentGuardrailMatches instanceId={access.instanceId!} />

      <GuardrailsForm
        instanceId={access.instanceId!}
        config={config.data}
        canWrite={access.canWrite}
      />

      <AppliesToBox />
    </Stack>
  ));
};
