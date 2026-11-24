import type { DashboardInstanceAiGatewayConsumerLimitsGetOutput } from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayConsumerLimits } from '@metorial/state';
import { Button, Spacer } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import {
  isLimitDraftsValid,
  type LimitDraft,
  LimitsEditor,
  limitsToDrafts,
  toLimitsBody
} from '../common/limitsEditor';
import { ConsumerPicker } from '../common/pickers';
import { showSpendAlertDialog } from '../alerts/form';
import { getSpendLimits } from '../alerts/lib';

let consumerParam = 'consumer';

let Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
`;

let PickerWrapper = styled.div`
  max-width: 420px;
`;

let ConsumerLimitsEditor = ({
  instanceId,
  consumerId,
  consumerLimits,
  canWrite
}: {
  instanceId: string;
  consumerId: string;
  consumerLimits: DashboardInstanceAiGatewayConsumerLimitsGetOutput;
  canWrite: boolean;
}) => {
  let replace = useAiGatewayConsumerLimits(instanceId, consumerId).useReplaceMutator();
  let saved = limitsToDrafts(consumerLimits.limits);
  let [drafts, setDrafts] = useState<LimitDraft[]>(saved);

  let dirty = JSON.stringify(drafts) != JSON.stringify(saved);
  let spendLimits = getSpendLimits(consumerLimits.limits);
  let consumerName = consumerLimits.consumer?.name || consumerLimits.consumer?.email;

  return (
    <>
      <LimitsEditor
        value={drafts}
        onChange={setDrafts}
        usage={consumerLimits.limits}
        disabled={!canWrite}
        emptyMessage="No consumer limits. Each token's own limits and the instance limits still apply."
      />

      {canWrite && (
        <Footer>
          {spendLimits.length > 0 && !dirty && (
            <Button
              size="2"
              variant="outline"
              onClick={() =>
                showSpendAlertDialog({
                  instanceId,
                  prefill: {
                    scope: 'consumer',
                    consumerId,
                    consumerName,
                    limitId: spendLimits[0]!.id
                  }
                })
              }
            >
              Add Alert
            </Button>
          )}
          {dirty && (
            <Button
              size="2"
              variant="outline"
              disabled={replace.isLoading}
              onClick={() => setDrafts(saved)}
            >
              Discard
            </Button>
          )}
          <Button
            size="2"
            disabled={!dirty || !isLimitDraftsValid(drafts)}
            loading={replace.isLoading}
            success={replace.isSuccess}
            onClick={() => replace.mutate({ limits: toLimitsBody(drafts) })}
          >
            Save Consumer Limits
          </Button>
        </Footer>
      )}
      <replace.RenderError />
    </>
  );
};

let ConsumerLimitsContent = ({
  instanceId,
  consumerId,
  canWrite
}: {
  instanceId: string;
  consumerId: string;
  canWrite: boolean;
}) => {
  let consumerLimits = useAiGatewayConsumerLimits(instanceId, consumerId);

  return renderWithLoader({ consumerLimits })(({ consumerLimits }) => (
    <ConsumerLimitsEditor
      key={`${consumerId}:${String(consumerLimits.data.updatedAt)}`}
      instanceId={instanceId}
      consumerId={consumerId}
      consumerLimits={consumerLimits.data}
      canWrite={canWrite}
    />
  ));
};

export let ConsumerLimitsBox = ({
  instanceId,
  canWrite
}: {
  instanceId: string;
  canWrite: boolean;
}) => {
  let [params, setParams] = useSearchParams();
  let consumerId = params.get(consumerParam);

  let setConsumerId = (value: string | null) =>
    setParams(
      current => {
        let next = new URLSearchParams(current);
        if (value) next.set(consumerParam, value);
        else next.delete(consumerParam);
        return next;
      },
      { replace: true }
    );

  return (
    <Box
      title="Consumer Limits"
      description="Limits shared by all of a consumer's tokens, on top of each token's own limits"
    >
      <PickerWrapper>
        <ConsumerPicker
          instanceId={instanceId}
          hideLabel
          placeholder="Pick a consumer to view or change its limits"
          value={consumerId}
          onChange={value => setConsumerId(value)}
        />
      </PickerWrapper>

      {consumerId && (
        <>
          <Spacer size={14} />
          <ConsumerLimitsContent
            instanceId={instanceId}
            consumerId={consumerId}
            canWrite={canWrite}
          />
        </>
      )}
    </Box>
  );
};
