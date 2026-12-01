import { Paths } from '@metorial/frontend-config';
import { useReplayAiGatewayVirtualModel } from '@metorial/state';
import {
  Badge,
  Button,
  Callout,
  OptionToggle,
  Select,
  Spacer,
  Switch,
  Text
} from '@metorial/ui';
import { Box, Table } from '@metorial/ui-product';
import { RiHistoryLine } from '@remixicon/react';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { formatRelativeTime } from '../../../lib/formatDate';
import { useGatewayAccess } from '../common/access';
import { GatewayEmptyState } from '../common/emptyState';
import { formatUsd } from '../common/format';
import { useRequestPanelParam } from '../common/links';
import { ModelChip } from '../common/modelChip';
import { RequestPanel } from '../requests/requestPanel';
import type { VirtualModel } from './definition';
import { useVirtualModelDraft } from './draft';
import { Mono } from './editor/styles';

let limits = [10, 20, 50];

let Controls = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
`;

let Summary = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 20px;
`;

let RouteCell = ({ ruleId, model }: { ruleId: string | null; model: string | null }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
    {model ? (
      <ModelChip slug={model} link={false} />
    ) : (
      <Text as="span" size="2" color="gray600">
        Not routed
      </Text>
    )}
    <Text as="span" size="1" color="gray600">
      <Mono>{ruleId ?? 'otherwise'}</Mono>
    </Text>
  </span>
);

export let VirtualModelReplay = ({ virtualModel }: { virtualModel: VirtualModel }) => {
  let access = useGatewayAccess();
  let { organization, project, instance } = useInstanceContext();
  let instanceId = access.instanceId;
  let draft = useVirtualModelDraft(instanceId, virtualModel);
  let replay = useReplayAiGatewayVirtualModel();
  let [requestId, setRequestId] = useRequestPanelParam();

  let [limit, setLimit] = useState(20);
  let [source, setSource] = useState<'draft' | 'live'>(draft.isDirty ? 'draft' : 'live');
  let [changedOnly, setChangedOnly] = useState(false);

  let effectiveSource = draft.isDirty ? source : 'live';
  let contentLogging = access.config.data?.settings.contentLogging.enabled;
  let canReplay = access.canReadLogs === true;

  let run = () => {
    if (!instanceId) return;
    replay.mutate({
      instanceId,
      virtualModelId: virtualModel.id,
      limit,
      ...(effectiveSource == 'draft' ? { definition: draft.definitionInput } : {})
    });
  };

  let data = replay.data;
  let ranSource = replay.input?.definition ? 'draft' : 'live';
  let rows = (data?.results ?? []).filter(result => !changedOnly || result.changed);

  return (
    <>
      {contentLogging === false && (
        <>
          <Callout
            color="orange"
            action={
              <Link to={Paths.instance.aiGateway.settings(organization, project, instance)}>
                <Button as="span" size="2" variant="outline">
                  Open Settings
                </Button>
              </Link>
            }
          >
            Content logging is off, so new requests can't be replayed. Turn it on in gateway
            settings to replay future traffic.
          </Callout>
          <Spacer height={16} />
        </>
      )}

      {!canReplay && (
        <>
          <Callout color="gray">You need access to request logs to replay traffic.</Callout>
          <Spacer height={16} />
        </>
      )}

      <Box
        title="Replay Recent Requests"
        description="Re-run routing for logged requests and see which ones would land somewhere else. Nothing is sent to a model; only the decision model runs."
        rightActions={
          <Controls>
            {draft.isDirty && (
              <OptionToggle
                size="2"
                items={[
                  { id: 'draft', label: 'Draft' },
                  { id: 'live', label: `v${draft.liveVersion?.number ?? ''}` }
                ]}
                value={effectiveSource}
                onChange={value => setSource(value as 'draft' | 'live')}
              />
            )}
            <div style={{ width: 130 }}>
              <Select
                label="Requests"
                hideLabel
                size="2"
                value={String(limit)}
                items={limits.map(value => ({ id: String(value), label: `Last ${value}` }))}
                onChange={value => setLimit(Number(value))}
              />
            </div>
            <Button
              size="2"
              iconLeft={<RiHistoryLine />}
              onClick={run}
              loading={replay.isLoading}
              disabled={!canReplay}
            >
              Replay
            </Button>
          </Controls>
        }
      >
        {data ? (
          <Summary>
            <Text size="2" weight="strong">
              {data.summary.changed} of {data.summary.replayed} would change
            </Text>
            <Text size="2" color="gray600">
              Replayed against{' '}
              {ranSource == 'draft' ? 'your draft' : `v${draft.liveVersion?.number}`}
            </Text>
            <Text size="2" color="gray600">
              Decision cost for this replay: {formatUsd(data.summary.decisionCostUsd)}
            </Text>
          </Summary>
        ) : (
          <Text size="2" color="gray600">
            {draft.isDirty
              ? 'Compares what each request originally did with what your unsaved draft would do.'
              : `Compares what each request originally did with what v${draft.liveVersion?.number ?? ''} does now. Edit the definition to replay a draft.`}
          </Text>
        )}
      </Box>

      {data && (
        <>
          <Spacer height={16} />
          {data.results.length ? (
            <Box
              title="Results"
              rightActions={
                <Switch
                  label="Changed Only"
                  checked={changedOnly}
                  onCheckedChange={setChangedOnly}
                />
              }
              noPadding
            >
              <Table
                headers={['Request', 'Received', 'Was', 'Would Be', '']}
                data={rows.map(result => ({
                  onClick: () => setRequestId(result.inferenceLogId),
                  data: [
                    <Mono key="id">{result.inferenceLogId}</Mono>,
                    formatRelativeTime(result.receivedAt),
                    <RouteCell key="was" {...result.original} />,
                    result.replayed ? (
                      <RouteCell key="now" {...result.replayed} />
                    ) : (
                      <Text key="now" size="2" color="red900">
                        {result.error ?? 'Could not replay'}
                      </Text>
                    ),
                    result.error ? (
                      <Badge key="status" color="red">
                        Error
                      </Badge>
                    ) : result.changed ? (
                      <Badge key="status" color="orange">
                        Changed
                      </Badge>
                    ) : (
                      <Text key="status" size="2" color="gray600">
                        Same
                      </Text>
                    )
                  ]
                }))}
              />
            </Box>
          ) : (
            <GatewayEmptyState
              compact
              icon={<RiHistoryLine />}
              title="Nothing to replay yet"
              description="Replay needs recent requests to this virtual model that were logged with content."
            />
          )}
        </>
      )}

      <RequestPanel inferenceLogId={requestId} onClose={() => setRequestId(null)} />
    </>
  );
};
