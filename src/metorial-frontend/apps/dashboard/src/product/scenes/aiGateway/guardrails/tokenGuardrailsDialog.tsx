import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayConfig, useAiGatewayToken } from '@metorial/state';
import {
  Button,
  Callout,
  Dialog,
  OptionToggle,
  showModal,
  Spacer,
  Text,
  toast
} from '@metorial/ui';
import React, { useState } from 'react';
import { useGatewayAccess } from '../common/access';
import {
  countPolicyChecks,
  draftToPolicy,
  getPolicyDraftErrors,
  policyToDraft
} from './policy';
import { GuardrailPolicyEditor } from './policyEditor';

type Mode = 'instance' | 'custom';

let modeItems: { id: Mode; label: string }[] = [
  { id: 'instance', label: 'Use the Instance Policy' },
  { id: 'custom', label: 'Custom Policy for This Token' }
];

let describeInstancePolicy = (checks: number) =>
  checks == 0
    ? 'The instance has no guardrails turned on, so requests with this token are not checked.'
    : `Requests with this token use the instance policy (${checks} ${checks == 1 ? 'check' : 'checks'} on).`;

let TokenGuardrailsForm = ({
  instanceId,
  tokenId,
  close
}: {
  instanceId: string;
  tokenId: string;
  close: () => void;
}) => {
  let access = useGatewayAccess();
  let token = useAiGatewayToken(instanceId, tokenId);
  let config = useAiGatewayConfig(instanceId);
  let update = token.useUpdateMutator();

  return renderWithLoader({ token, config })(({ token, config }) => {
    let instancePolicy = config.data.settings.guardrails;

    return (
      <Editor
        tokenName={token.data.name}
        tokenPolicy={token.data.guardrails}
        instancePolicy={instancePolicy}
        canWrite={access.canWrite}
        saving={update.isLoading}
        error={<update.RenderError />}
        onCancel={close}
        onSave={async policy => {
          let [res] = await update.mutate({ guardrails: policy });
          if (!res) return;

          toast.success('Guardrails saved');
          close();
        }}
      />
    );
  });
};

type StoredPolicy = Parameters<typeof policyToDraft>[0];

let Editor = ({
  tokenName,
  tokenPolicy,
  instancePolicy,
  canWrite,
  saving,
  error,
  onCancel,
  onSave
}: {
  tokenName: string;
  tokenPolicy: StoredPolicy;
  instancePolicy: StoredPolicy;
  canWrite: boolean;
  saving: boolean;
  error: React.ReactNode;
  onCancel: () => void;
  onSave: (policy: NonNullable<ReturnType<typeof draftToPolicy>> | null) => void;
}) => {
  let [mode, setMode] = useState<Mode>(tokenPolicy ? 'custom' : 'instance');
  let [draft, setDraft] = useState(() => policyToDraft(tokenPolicy ?? instancePolicy));

  let errors = mode == 'custom' ? getPolicyDraftErrors(draft) : [];

  return (
    <>
      <Dialog.Title>Guardrails for {tokenName}</Dialog.Title>
      <Dialog.Description>
        A custom policy replaces the instance policy for this token as a whole.
      </Dialog.Description>

      <OptionToggle
        ariaLabel="Guardrail policy"
        size="2"
        fullWidth
        items={modeItems}
        value={mode}
        disabled={!canWrite}
        onChange={value => setMode(value as Mode)}
      />

      <Spacer size={16} />

      {mode == 'instance' ? (
        <Callout color="gray">
          {describeInstancePolicy(countPolicyChecks(instancePolicy))}
        </Callout>
      ) : (
        <>
          <GuardrailPolicyEditor value={draft} disabled={!canWrite} onChange={setDraft} />
          {draftToPolicy(draft) === null ? (
            <>
              <Spacer size={12} />
              <Text size="2" color="gray600">
                With every check off, requests with this token skip guardrails entirely.
              </Text>
            </>
          ) : null}
        </>
      )}

      <Spacer size={16} />

      {error}

      <Dialog.Actions>
        <Button type="button" variant="outline" size="2" disabled={saving} onClick={onCancel}>
          {canWrite ? 'Cancel' : 'Close'}
        </Button>
        {canWrite ? (
          <Button
            type="button"
            size="2"
            loading={saving}
            disabled={errors.length > 0}
            onClick={() => onSave(mode == 'instance' ? null : (draftToPolicy(draft) ?? {}))}
          >
            Save
          </Button>
        ) : null}
      </Dialog.Actions>
    </>
  );
};

export let showTokenGuardrailsDialog = (opts: { instanceId: string; tokenId: string }) => {
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={680}>
      <TokenGuardrailsForm instanceId={opts.instanceId} tokenId={opts.tokenId} close={close} />
    </Dialog.Wrapper>
  ));
};
