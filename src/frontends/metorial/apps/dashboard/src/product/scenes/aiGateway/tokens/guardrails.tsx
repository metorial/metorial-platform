import { renderWithLoader } from '@metorial/data-hooks';
import { DetailsSettingsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { useAiGatewayConfig } from '@metorial/state';
import { Button, Callout, Flex, SelectList, Text } from '@metorial/ui';
import { RiArrowRightLine, RiRefreshLine } from '@remixicon/react';
import { isEqual } from 'lodash';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { GuardrailTesterButton } from '../guardrails/guardrailTester';
import {
  countPolicyChecks,
  draftToPolicy,
  getPolicyDraftErrors,
  guardrailCheckIds,
  isCheckDifferent,
  policyToDraft,
  type StoredPolicy
} from '../guardrails/policy';
import { GuardrailPolicyEditor } from '../guardrails/policyEditor';
import { SaveChangesButton } from '../settings/saveChangesButton';
import { type GatewayToken, useCurrentToken } from './shared';

type Mode = 'instance' | 'custom' | 'none';

let modeItems: { id: Mode; label: string; description: string }[] = [
  {
    id: 'instance',
    label: 'Use Instance Policy',
    description: 'Follows the instance policy, including future changes to it.'
  },
  {
    id: 'custom',
    label: 'Custom Policy',
    description: 'Replaces the instance policy for this token only.'
  },
  {
    id: 'none',
    label: 'No Guardrails',
    description: 'Nothing is checked for requests made with this token.'
  }
];

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

let SectionHeader = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
`;

let SectionText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

let modeOf = (policy: StoredPolicy | undefined): Mode =>
  !policy ? 'instance' : countPolicyChecks(policy) ? 'custom' : 'none';

let GuardrailsForm = ({
  instanceId,
  tokenPolicy,
  instancePolicy,
  canWrite
}: {
  instanceId: string;
  tokenPolicy: StoredPolicy;
  instancePolicy: StoredPolicy;
  canWrite: boolean;
}) => {
  let { organization, project, instance } = useInstanceContext();
  let update = useCurrentToken().token.useUpdateMutator();

  let savedMode = modeOf(tokenPolicy);
  let instanceDraft = policyToDraft(instancePolicy);
  let savedDraft = savedMode == 'custom' ? policyToDraft(tokenPolicy) : instanceDraft;

  let [mode, setMode] = useState<Mode>(savedMode);
  let [draft, setDraft] = useState(savedDraft);

  let draftPolicy = draftToPolicy(draft);
  let dirty =
    mode != savedMode ||
    (mode == 'custom' && !isEqual(draftPolicy, draftToPolicy(savedDraft)));

  let errors =
    mode == 'custom'
      ? draftPolicy
        ? getPolicyDraftErrors(draft)
        : ['Turn on at least one check, or choose No Guardrails.']
      : [];

  let differing = guardrailCheckIds.filter(id => isCheckDifferent(draft, instanceDraft, id));
  let instanceChecks = countPolicyChecks(instancePolicy);
  let instancePath = Paths.instance.aiGateway.guardrails(organization, project, instance);

  let effectivePolicy =
    mode == 'custom' ? draftPolicy : mode == 'instance' ? draftToPolicy(instanceDraft) : null;

  let tester = (
    <GuardrailTesterButton
      instanceId={instanceId}
      policy={effectivePolicy}
      description={
        mode == 'custom'
          ? `Try this custom policy${dirty ? ', including unsaved changes,' : ''} on sample text. Nothing is sent to a model or logged.`
          : 'Try the instance policy on sample text. Nothing is sent to a model or logged.'
      }
    />
  );

  let save = () =>
    update.mutate({
      guardrails: mode == 'instance' ? null : mode == 'none' ? {} : (draftPolicy ?? {})
    });

  return (
    <Stack>
      <SelectList
        label="Policy"
        hideLabel
        items={modeItems}
        value={mode}
        disabled={!canWrite}
        onChange={value => {
          if (!value) return;
          if (value == 'custom' && mode != 'custom' && savedMode != 'custom') {
            setDraft(instanceDraft);
          }
          setMode(value as Mode);
        }}
      />

      {mode == 'instance' && (
        <>
          <SectionHeader>
            <SectionText>
              <Text size="2" weight="strong">
                Instance Policy
              </Text>
              <Text size="2" color="gray600">
                {instanceChecks
                  ? 'This is what applies to this token today.'
                  : 'The instance has no checks turned on, so requests with this token are not checked.'}
              </Text>
            </SectionText>
            <Flex gap={8}>
              {tester}
              <Link to={instancePath}>
                <Button as="span" variant="outline" size="2" iconRight={<RiArrowRightLine />}>
                  Edit Instance Policy
                </Button>
              </Link>
            </Flex>
          </SectionHeader>

          <GuardrailPolicyEditor value={instanceDraft} readOnly />
        </>
      )}

      {mode == 'custom' && (
        <>
          <SectionHeader>
            <SectionText>
              <Text size="2" weight="strong">
                Custom Policy
              </Text>
              <Text size="2" color="gray600">
                {differing.length
                  ? `${differing.length} ${differing.length == 1 ? 'check differs' : 'checks differ'} from the instance policy.`
                  : 'Same as the instance policy right now.'}{' '}
                Later changes to the instance policy don't apply here.
              </Text>
            </SectionText>
            <Flex gap={8}>
              {tester}
              {canWrite && (
                <Button
                  type="button"
                  variant="outline"
                  size="2"
                  iconLeft={<RiRefreshLine />}
                  disabled={!differing.length}
                  onClick={() => setDraft(instanceDraft)}
                >
                  Reset to Instance Policy
                </Button>
              )}
            </Flex>
          </SectionHeader>

          <GuardrailPolicyEditor
            value={draft}
            compareTo={instanceDraft}
            disabled={!canWrite}
            onChange={setDraft}
          />
        </>
      )}

      {mode == 'none' && (
        <Callout color="orange">
          Requests with this token skip every check. Prompts reach the model unchanged and
          nothing is flagged
          {instanceChecks
            ? `, even though the instance policy has ${instanceChecks} ${instanceChecks == 1 ? 'check' : 'checks'} on`
            : ''}
          . Use this for trusted internal workloads only.
        </Callout>
      )}

      {canWrite && (
        <SaveChangesButton
          dirty={dirty}
          canSave={!errors.length}
          saving={update.isLoading}
          saved={update.isSuccess}
          hint={errors[0]}
          onSave={() => void save()}
          error={<update.RenderError />}
        />
      )}
    </Stack>
  );
};

export let TokenGuardrails = ({
  instanceId,
  token
}: {
  instanceId: string;
  token: GatewayToken;
}) => {
  let { access } = useCurrentToken();
  let config = useAiGatewayConfig(instanceId);

  return (
    <DetailsSettingsLayout
      title="Guardrails"
      description="Choose which checks run on requests made with this token."
    >
      {renderWithLoader({ config })(({ config }) => (
        <GuardrailsForm
          key={JSON.stringify(token.guardrails ?? null)}
          instanceId={instanceId}
          tokenPolicy={token.guardrails as StoredPolicy}
          instancePolicy={config.data.settings.guardrails as StoredPolicy}
          canWrite={access.canWrite && !token.revokedAt}
        />
      ))}
    </DetailsSettingsLayout>
  );
};
