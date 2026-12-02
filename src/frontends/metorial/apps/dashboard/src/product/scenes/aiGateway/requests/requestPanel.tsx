import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { PageHeader } from '@metorial/layout';
import { useAiGatewayInferenceLog, useCurrentInstance } from '@metorial/state';
import { Button, Flex, Panel, theme, useCopy } from '@metorial/ui';
import { RiArrowRightLine, RiExternalLinkLine, RiLink, RiPlayLine } from '@remixicon/react';
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { formatUsd } from '../common/format';
import { requestHref, useGatewayLinks } from '../common/links';
import { ModelChip } from '../common/modelChip';
import { GatewayStatusBadge } from '../common/statusBadge';
import { RequestConversation } from './contentView';
import {
  CacheCallout,
  ErrorCallouts,
  formatExactTime,
  hasGuardrailMatches,
  RequestDetails,
  RequestFigures,
  RequestGuardrails,
  RequestMetadata,
  RequestTiming,
  TokenLedger
} from './details';
import { RequestSection } from './parts';
import { RouteTrace } from './routeTrace';
import { servedModelSlug, type AiGatewayInferenceLog } from './summary';

type Variant = 'page' | 'panel';

let Stack = styled.div<{ $gap: number }>`
  display: flex;
  flex-direction: column;
  gap: ${p => p.$gap}px;
  min-width: 0;
`;

let PageColumns = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  align-items: start;
  gap: 40px;

  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

let PanelPair = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 32px;

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

let MetaRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  min-width: 0;
  font-size: 13px;
  color: ${theme.colors.gray650};
`;

let Arrow = styled.span`
  display: inline-flex;
  color: ${theme.colors.gray500};

  svg {
    width: 14px;
    height: 14px;
  }
`;

let PanelTop = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

let replayable = (log: AiGatewayInferenceLog) =>
  log.hasContent && (log.operation == 'generate' || log.operation == 'stream');

let useRequestUrl = (inferenceLogId: string) => {
  let links = useGatewayLinks();
  return new URL(links.requestHref(inferenceLogId), window.location.origin).toString();
};

let CopyRequestLink = ({ inferenceLogId }: { inferenceLogId: string }) => {
  let { copy } = useCopy(useRequestUrl(inferenceLogId));

  return (
    <Button
      size="2"
      variant="outline"
      icon={<RiLink />}
      aria-label="Copy Link"
      title="Copy Link"
      onClick={() => copy()}
    />
  );
};

let RequestMeta = ({ log }: { log: AiGatewayInferenceLog }) => {
  let links = useGatewayLinks();
  let served = servedModelSlug(log);
  let requestedDiffers = !log.virtualModel && log.requestedModel != served;

  return (
    <MetaRow>
      <GatewayStatusBadge status={log.status} />
      {log.virtualModel ? (
        <>
          <ModelChip slug={log.virtualModel.slug} virtualModelId={log.virtualModel.id} />
          <Arrow>
            <RiArrowRightLine />
          </Arrow>
        </>
      ) : null}
      <ModelChip slug={served} lab={log.model?.labSlug} />
      {requestedDiffers ? <span>requested {log.requestedModel}</span> : null}
      <span>{formatExactTime(log.createdAt)}</span>
      {log.token ? (
        <span>
          via <Link to={links.tokenHref(log.token.id)}>{log.token.name}</Link>
        </span>
      ) : null}
    </MetaRow>
  );
};

let RequestActions = ({ log, variant }: { log: AiGatewayInferenceLog; variant: Variant }) => {
  let ctx = useInstanceContext();
  let links = useGatewayLinks();
  let navigate = useNavigate();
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
    <Flex gap={8} align="center">
      {canReplay ? (
        <Button
          size="2"
          iconLeft={<RiPlayLine />}
          onClick={() => navigate(playgroundHref)}
          menu={
            testHref
              ? [
                  {
                    id: 'test',
                    label: 'Test in Virtual Model',
                    onClick: () => navigate(testHref)
                  }
                ]
              : undefined
          }
        >
          Open in Playground
        </Button>
      ) : null}
      <CopyRequestLink inferenceLogId={log.id} />
      {variant == 'panel' ? (
        <Link to={links.requestHref(log.id)}>
          <Button
            as="span"
            size="2"
            variant="outline"
            icon={<RiExternalLinkLine />}
            aria-label="Open Page"
            title="Open Page"
          />
        </Link>
      ) : null}
    </Flex>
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
  let metadata = Object.entries(log.metadata ?? {});

  let openRequest = (id: string) => navigate(requestHref(ctx, id));

  let settingsHref = Paths.instance.aiGateway.settings(
    ctx.organization,
    ctx.project,
    ctx.instance
  );

  let overview = (
    <Stack $gap={16}>
      <RequestFigures log={log} />
      <RequestTiming log={log} />
      <ErrorCallouts log={log} />
      <CacheCallout log={log} onOpenRequest={openRequest} />
    </Stack>
  );

  let conversation = (
    <RequestConversation
      instanceId={instanceId}
      log={log}
      inferenceUrl={access.config.data?.inferenceUrl}
      settingsHref={settingsHref}
      canWrite={access.canWrite}
      plain={variant == 'page'}
    />
  );

  let guardrails =
    log.guardrails && hasGuardrailMatches(log) ? (
      <RequestSection
        title="Guardrails"
        aside={log.guardrails.blocked ? 'Blocked this request' : 'Matched without blocking'}
      >
        <RequestGuardrails guardrails={log.guardrails} />
      </RequestSection>
    ) : null;

  let tokens = (
    <RequestSection
      title="Tokens & Cost"
      plain={variant == 'page'}
      aside={formatUsd(log.cost.totalUsd)}
    >
      <TokenLedger log={log} />
    </RequestSection>
  );

  let route = (
    <RequestSection title="Route">
      <RouteTrace log={log} />
    </RequestSection>
  );

  let details = (
    <RequestSection title="Details">
      <RequestDetails log={log} />
    </RequestSection>
  );

  let metadataSection = (
    <RequestSection title="Metadata" aside={metadata.length ? undefined : 'None sent'}>
      {metadata.length ? <RequestMetadata metadata={metadata} /> : null}
    </RequestSection>
  );

  if (variant == 'page') {
    return (
      <Stack $gap={28}>
        <PageHeader
          size="5"
          title="Request"
          pagination={[
            {
              label: 'Requests',
              href: Paths.instance.aiGateway.requests(
                ctx.organization,
                ctx.project,
                ctx.instance
              )
            },
            { label: log.id, href: requestHref(ctx, log.id) }
          ]}
          subHeader={<RequestMeta log={log} />}
          actions={<RequestActions log={log} variant="page" />}
        />

        {overview}

        <PageColumns>
          <Stack $gap={20}>
            {conversation}
            {guardrails}
          </Stack>
          <Stack $gap={20}>
            {tokens}
            {route}
            {details}
            {metadataSection}
          </Stack>
        </PageColumns>
      </Stack>
    );
  }

  return (
    <Stack $gap={20}>
      <PanelTop>
        <RequestMeta log={log} />
        <RequestActions log={log} variant="panel" />
      </PanelTop>

      {overview}
      {conversation}
      {guardrails}

      <PanelPair>
        {tokens}
        {route}
      </PanelPair>

      {details}
      {metadataSection}
    </Stack>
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
    width={880}
  >
    {inferenceLogId ? <PanelBody inferenceLogId={inferenceLogId} /> : null}
  </Panel.Wrapper>
);
