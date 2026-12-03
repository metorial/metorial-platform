import { renderWithLoader } from '@metorial/data-hooks';
import { DetailsSettingsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { useAiGatewayCustomRules, useUpdateAiGatewayCustomRules } from '@metorial/state';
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
  policyToRulesetBody,
  type RulesetGuardrails,
  rulesetToPolicy,
  type StoredPolicy
} from '../guardrails/policy';
import { GuardrailPolicyEditor } from '../guardrails/policyEditor';
import { SaveChangesButton } from '../settings/saveChangesButton';
import { type GatewayToken, useCurrentToken } from './shared';

type Mode = 'instance' | 'custom' | 'none';

let modeItems: { id: Mode; label: string; description: string }[] = [
  {
    id: 'instance',
    label: 'Inherit',
    description:
      'Follows the global guardrails and any rulesets that apply to this token, including future changes.'
  },
  {
    id: 'custom',
    label: 'Custom Policy',
    description: 'Replaces the inherited guardrails for this token only.'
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

let modeOf = (guardrails: RulesetGuardrails | null): Mode =>
  !guardrails
    ? 'instance'
    : countPolicyChecks(rulesetToPolicy(guardrails))
      ? 'custom'
      : 'none';

let allChecksOff = {
  pii: { enabled: false },
  secrets: { enabled: false },
  blockedTerms: { enabled: false }
};

let GuardrailsForm = ({
  instanceId,
  tokenId,
  tokenGuardrails,
  instancePolicy,
  canWrite
}: {
  instanceId: string;
  tokenId: string;
  tokenGuardrails: RulesetGuardrails | null;
  instancePolicy: StoredPolicy;
  canWrite: boolean;
}) => {
  let { organization, project, instance } = useInstanceContext();
  let update = useUpdateAiGatewayCustomRules();

  let tokenPolicy = rulesetToPolicy(tokenGuardrails);
  let savedMode = modeOf(tokenGuardrails);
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
          : 'Try the global guardrails on sample text. Nothing is sent to a model or logged.'
      }
    />
  );

  let save = () =>
    update.mutate({
      instanceId,
      scope: 'token',
      tokenId,
      config: {
        guardrails:
          mode == 'instance'
            ? null
            : mode == 'none'
              ? allChecksOff
              : policyToRulesetBody(draftPolicy)
      }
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
                Global Guardrails
              </Text>
              <Text size="2" color="gray600">
                {instanceChecks
                  ? 'This is what applies to this token today.'
                  : 'The global guardrails have no checks turned on, so requests with this token are not checked.'}
              </Text>
            </SectionText>
            <Flex gap={8}>
              {tester}
              <Link to={instancePath}>
                <Button as="span" variant="outline" size="2" iconRight={<RiArrowRightLine />}>
                  Edit Global Guardrails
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
                  ? `${differing.length} ${differing.length == 1 ? 'check differs' : 'checks differ'} from the global guardrails.`
                  : 'Same as the global guardrails right now.'}{' '}
                Later changes to the global guardrails don't apply here.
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
                  Reset to Global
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
  let globalRules = useAiGatewayCustomRules(instanceId, { scope: 'instance' });
  let tokenRules = useAiGatewayCustomRules(instanceId, { scope: 'token', tokenId: token.id });

  return (
    <DetailsSettingsLayout
      title="Guardrails"
      description="Choose which checks run on requests made with this token."
    >
      {renderWithLoader({ globalRules, tokenRules })(({ globalRules, tokenRules }) => {
        let tokenGuardrails = tokenRules.data.items[0]?.config.guardrails ?? null;

        return (
          <GuardrailsForm
            key={JSON.stringify(tokenGuardrails)}
            instanceId={instanceId}
            tokenId={token.id}
            tokenGuardrails={tokenGuardrails}
            instancePolicy={rulesetToPolicy(globalRules.data.items[0]?.config.guardrails)}
            canWrite={access.canWrite && !token.revokedAt}
          />
        );
      })}
    </DetailsSettingsLayout>
  );
};
