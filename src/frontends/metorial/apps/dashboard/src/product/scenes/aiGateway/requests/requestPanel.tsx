import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { JsonViewer, type JsonValue } from '@metorial/json-viewer';
import { useAiGatewayInferenceLog, useCurrentInstance } from '@metorial/state';
import { Button, Datalist, Flex, Panel, Spacer, Tabs, Text, useCopy } from '@metorial/ui';
import { RiExternalLinkLine, RiFlaskLine, RiLink, RiPlayLine } from '@remixicon/react';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { formatDurationMs, formatUsd } from '../common/format';
import { requestHref, useGatewayLinks } from '../common/links';
import { ModelChip } from '../common/modelChip';
import { GatewayStatusBadge } from '../common/statusBadge';
import { useSearchParamOption } from '../usage/params';
import { RequestContentTab } from './contentView';
import { formatExactTime, RequestMetadataTab, RequestOverviewTab } from './details';
import { Mono } from './parts';
import { RouteTrace } from './routeTrace';
import {
  dialectLabels,
  operationLabels,
  servedModelSlug,
  sourceLabels,
  type AiGatewayInferenceLog
} from './summary';
import { describeRoute, useConnectionNames } from './table';

type Variant = 'page' | 'panel';

let tabIds = ['overview', 'routing', 'content', 'metadata', 'raw'] as const;

type TabId = (typeof tabIds)[number];

let tabs: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'routing', label: 'Routing' },
  { id: 'content', label: 'Content' },
  { id: 'metadata', label: 'Metadata' },
  { id: 'raw', label: 'Raw JSON' }
];

let Summary = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

let replayable = (log: AiGatewayInferenceLog) =>
  log.hasContent && (log.operation == 'generate' || log.operation == 'stream');

let useRequestUrl = (inferenceLogId: string) => {
  let links = useGatewayLinks();
  return new URL(links.requestHref(inferenceLogId), window.location.origin).toString();
};

export let CopyRequestLink = ({ inferenceLogId }: { inferenceLogId: string }) => {
  let { copy } = useCopy(useRequestUrl(inferenceLogId));

  return (
    <Button size="2" variant="outline" iconLeft={<RiLink />} onClick={() => copy()}>
      Copy Link
    </Button>
  );
};

let RequestActions = ({ log, variant }: { log: AiGatewayInferenceLog; variant: Variant }) => {
  let ctx = useInstanceContext();
  let links = useGatewayLinks();
  let canReplay = replayable(log);

  let playgroundHref = `${Paths.instance.aiGateway.playground(
    ctx.organization,
    ctx.project,
    ctx.instance
  )}?${new URLSearchParams({ from: log.id })}`;

  let testHref = log.virtualModel
    ? `${links.virtualModelHref(log.virtualModel.id, 'test')}?${new URLSearchParams({ from: log.id })}`
    : null;

  return (
    <Flex gap={8} wrap="wrap">
      {canReplay ? (
        <Link to={playgroundHref}>
          <Button as="span" size="2" variant="outline" iconLeft={<RiPlayLine />}>
            Open in Playground
          </Button>
        </Link>
      ) : null}
      {canReplay && testHref ? (
        <Link to={testHref}>
          <Button as="span" size="2" variant="outline" iconLeft={<RiFlaskLine />}>
            Test in Virtual Model
          </Button>
        </Link>
      ) : null}
      {variant == 'panel' ? (
        <>
          <Link to={links.requestHref(log.id)}>
            <Button as="span" size="2" variant="outline" iconLeft={<RiExternalLinkLine />}>
              Open Page
            </Button>
          </Link>
          <CopyRequestLink inferenceLogId={log.id} />
        </>
      ) : null}
    </Flex>
  );
};

let RequestSummary = ({
  instanceId,
  log,
  variant
}: {
  instanceId: string;
  log: AiGatewayInferenceLog;
  variant: Variant;
}) => {
  let links = useGatewayLinks();
  let connectionNames = useConnectionNames(instanceId);
  let served = servedModelSlug(log);

  return (
    <Summary>
      <Flex align="center" gap={10} wrap="wrap">
        <GatewayStatusBadge status={log.status} />
        {log.virtualModel ? (
          <ModelChip slug={log.virtualModel.slug} virtualModelId={log.virtualModel.id} />
        ) : null}
        <ModelChip slug={served} lab={log.model?.labSlug} />
        <Text as="span" size="2" color="gray600">
          {formatExactTime(log.createdAt)}
        </Text>
      </Flex>

      <RequestActions log={log} variant={variant} />

      <Datalist
        items={[
          { label: 'Request ID', value: <Mono>{log.id}</Mono> },
          { label: 'Requested', value: <Mono>{log.requestedModel}</Mono> },
          { label: 'Served By', value: log.model ? <Mono>{log.model.slug}</Mono> : '—' },
          {
            label: 'Provider',
            value: log.route
              ? describeRoute(log.route, connectionNames)
              : 'Not sent to a provider'
          },
          {
            label: 'Token',
            value: log.token ? (
              <Link to={links.tokenHref(log.token.id)}>{log.token.name}</Link>
            ) : (
              <Mono>{log.tokenId}</Mono>
            )
          },
          ...(log.consumer ? [{ label: 'Consumer', value: log.consumer.name }] : []),
          { label: 'API', value: dialectLabels[log.dialect] },
          { label: 'Operation', value: operationLabels[log.operation] },
          { label: 'Source', value: sourceLabels[log.source] },
          { label: 'Duration', value: formatDurationMs(log.timing.totalMs) },
          { label: 'Cost', value: formatUsd(log.cost.totalUsd) }
        ]}
      />
    </Summary>
  );
};

let DetailBody = ({
  instanceId,
  log,
  variant
}: {
  instanceId: string;
  log: AiGatewayInferenceLog;
  variant: Variant;
}) => {
  let ctx = useInstanceContext();
  let access = useGatewayAccess();
  let navigate = useNavigate();
  let [pageTab, setPageTab] = useSearchParamOption('tab', tabIds, 'overview');
  let [panelTab, setPanelTab] = useState<TabId>('overview');

  let tab = variant == 'page' ? pageTab : panelTab;
  let setTab = variant == 'page' ? setPageTab : setPanelTab;

  let openRequest = (id: string) => navigate(requestHref(ctx, id));

  let settingsHref = Paths.instance.aiGateway.settings(
    ctx.organization,
    ctx.project,
    ctx.instance
  );

  return (
    <>
      <RequestSummary instanceId={instanceId} log={log} variant={variant} />
      <Spacer size={24} />

      <Tabs current={tab} tabs={tabs} action={id => setTab(id as TabId)} />

      {tab == 'overview' ? <RequestOverviewTab log={log} onOpenRequest={openRequest} /> : null}
      {tab == 'routing' ? <RouteTrace log={log} /> : null}
      {tab == 'content' ? (
        <RequestContentTab
          instanceId={instanceId}
          log={log}
          inferenceUrl={access.config.data?.inferenceUrl}
          settingsHref={settingsHref}
          canWrite={access.canWrite}
        />
      ) : null}
      {tab == 'metadata' ? <RequestMetadataTab log={log} /> : null}
      {tab == 'raw' ? <JsonViewer value={log as unknown as JsonValue} /> : null}
    </>
  );
};

let DetailLoader = ({
  instanceId,
  inferenceLogId,
  variant
}: {
  instanceId: string | undefined;
  inferenceLogId: string;
  variant: Variant;
}) => {
  let log = useAiGatewayInferenceLog(instanceId, inferenceLogId);

  return renderWithLoader({ log })(({ log }) => (
    <DetailBody key={log.data.id} instanceId={instanceId!} log={log.data} variant={variant} />
  ));
};

export let RequestDetail = ({
  inferenceLogId,
  instanceId
}: {
  inferenceLogId: string;
  instanceId?: string;
}) => {
  let instance = useCurrentInstance();

  return (
    <DetailLoader
      instanceId={instanceId ?? instance.data?.id}
      inferenceLogId={inferenceLogId}
      variant="page"
    />
  );
};

let PanelBody = ({ inferenceLogId }: { inferenceLogId: string }) => {
  let instance = useCurrentInstance();

  return (
    <>
      <Panel.Header>
        <Panel.Title>Request</Panel.Title>
      </Panel.Header>

      <Panel.Content>
        <DetailLoader
          instanceId={instance.data?.id}
          inferenceLogId={inferenceLogId}
          variant="panel"
        />
        <Spacer size={10} />
      </Panel.Content>
    </>
  );
};

export let RequestPanel = ({
  inferenceLogId,
  onClose
}: {
  inferenceLogId: string | null;
  onClose: () => void;
}) => (
  <Panel.Wrapper
    isOpen={!!inferenceLogId}
    onOpenChange={open => !open && onClose()}
    width={960}
  >
    {inferenceLogId ? <PanelBody inferenceLogId={inferenceLogId} /> : null}
  </Panel.Wrapper>
);
