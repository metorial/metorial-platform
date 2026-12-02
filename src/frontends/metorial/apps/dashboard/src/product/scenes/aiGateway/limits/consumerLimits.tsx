import { Button, Spacer } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { showLimitAlertDialog } from '../alerts/form';
import { ConsumerPicker } from '../common/pickers';
import { LimitRecords } from './limitRecords';

let consumerParam = 'consumer';

let PickerWrapper = styled.div`
  max-width: 420px;
`;

let ConsumerLimitsContent = ({
  instanceId,
  consumerId,
  canWrite
}: {
  instanceId: string;
  consumerId: string;
  canWrite: boolean;
}) => (
  <LimitRecords
    key={consumerId}
    instanceId={instanceId}
    owner={{ scope: 'consumer', consumerId }}
    canWrite={canWrite}
    emptyMessage="No consumer limits. Each token's own limits and the instance limits still apply."
    rowActions={limit => (
      <Button
        size="1"
        variant="outline"
        onClick={() =>
          showLimitAlertDialog({
            instanceId,
            prefill: {
              scope: 'consumer',
              consumerId,
              consumerName: limit.consumer?.name || limit.consumer?.email,
              limitId: limit.id
            }
          })
        }
      >
        Add Alert
      </Button>
    )}
  />
);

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
