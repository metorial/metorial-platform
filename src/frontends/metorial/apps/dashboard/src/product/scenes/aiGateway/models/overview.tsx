import { renderWithLoader } from '@metorial/data-hooks';
import { Button, InlineCopy, OptionToggle } from '@metorial/ui';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGatewayAccess } from '../common/access';
import {
  GatewayCodeBody,
  GatewayCodeLanguageToggle,
  getGatewaySnippets,
  type GatewayCodeLanguage
} from '../common/codeTabs';
import { useGatewayInferenceUrl } from '../common/endpointCopy';
import type { GatewayUsageFilter } from '../common/filter/types';
import { useGatewayLinks, useOpenRequest } from '../common/links';
import type { GatewayModel } from '../catalog/model';
import { recentDays, useRecentRange } from '../catalog/range';
import { GatewayModelRequestsList } from '../requests/list';
import { GatewayCard, GatewayStack } from '../usage/card';
import { GatewayKpiTiles, useGatewayTotals } from '../usage/kpis';
import { GatewayTrafficChart } from '../usage/trafficChart';
import { ModelProviderSetup } from './providerSetup';
import { useModelRoutePreview } from './shared';

type Range = { from: Date; to: Date };

let recentRequestLimit = 5;

let usageIntervals = [
  { id: '1', days: 1, label: '24h' },
  { id: '7', days: 7, label: '7d' },
  { id: '30', days: 30, label: '30d' }
];

let ModelUsage = ({
  filter,
  range,
  days,
  onDaysChange
}: {
  filter: GatewayUsageFilter;
  range: Range;
  days: number;
  onDaysChange: (days: number) => void;
}) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();

  return (
    <GatewayStack $gap={16}>
      <GatewayCard
        title="Usage"
        actions={
          <>
            <OptionToggle
              size="1"
              ariaLabel="Usage interval"
              itemMinWidth={0}
              items={usageIntervals.map(({ id, label }) => ({ id, label }))}
              value={String(days)}
              onChange={next => onDaysChange(Number(next))}
            />

            <Link to={links.usageFor(filter, range)}>
              <Button as="span" size="1" variant="outline">
                View More
              </Button>
            </Link>
          </>
        }
        flush
      >
        <GatewayKpiTiles
          instanceId={access.instanceId!}
          filter={filter}
          range={range}
          frameless
        />
      </GatewayCard>

      <GatewayTrafficChart
        instanceId={access.instanceId!}
        filter={filter}
        range={range}
        title="Traffic"
        metrics={['requests', 'spend', 'tokens']}
        linkToRequests={access.canReadLogs}
      />
    </GatewayStack>
  );
};

let ModelRecentRequests = ({
  model,
  filter,
  range
}: {
  model: GatewayModel;
  filter: GatewayUsageFilter;
  range: Range;
}) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let openRequest = useOpenRequest();
  let query = useMemo(
    () => ({ model: [model.slug], limit: recentRequestLimit, order: 'desc' as const }),
    [model.slug]
  );

  return (
    <GatewayCard
      title="Recent Requests"
      description="Newest first"
      actions={
        <Link to={links.requestsFor(filter, range)}>
          <Button as="span" size="1" variant="outline">
            View All
          </Button>
        </Link>
      }
      flush
    >
      <GatewayModelRequestsList
        instanceId={access.instanceId!}
        query={query}
        listVariant="preview"
        listLimit={recentRequestLimit}
        sidePadding={18}
        onItemClick={row => openRequest(row.id)}
        emptyState="No requests yet."
      />
    </GatewayCard>
  );
};

let ModelCode = ({ model }: { model: GatewayModel }) => {
  let access = useGatewayAccess();
  let resolved = useGatewayInferenceUrl(access.config.data?.inferenceUrl);
  let [language, setLanguage] = useState<GatewayCodeLanguage>('curl');
  let snippets = getGatewaySnippets({
    inferenceUrl: resolved.inferenceUrl,
    model: model.slug
  });
  let snippet = snippets[language];

  return (
    <GatewayCard
      title="Use This Model"
      description="Call it by slug, with a gateway token as the API key."
      actions={
        <>
          <GatewayCodeLanguageToggle
            snippets={snippets}
            value={language}
            onChange={setLanguage}
          />
          <InlineCopy value={snippet.code} tooltip="Copy Code" />
        </>
      }
      flush
    >
      <GatewayCodeBody snippet={snippet} />
    </GatewayCard>
  );
};

export let ModelOverview = ({ model }: { model: GatewayModel }) => {
  let access = useGatewayAccess();
  let [days, setDays] = useState(recentDays);
  let range = useRecentRange(days);
  let longestRange = useRecentRange(
    Math.max(...usageIntervals.map(interval => interval.days))
  );
  let filter = useMemo<GatewayUsageFilter>(() => ({ model: [model.slug] }), [model.slug]);
  let preview = useModelRoutePreview(model.slug);
  let totals = useGatewayTotals({
    instanceId: access.instanceId,
    filter,
    range: longestRange
  });

  return (
    <GatewayStack>
      {renderWithLoader(
        { preview },
        { error: () => <ModelProviderSetup model={model} /> }
      )(({ preview }) =>
        preview.data.candidates.length ? null : <ModelProviderSetup model={model} />
      )}

      <ModelUsage filter={filter} range={range} days={days} onDaysChange={setDays} />

      {access.canReadLogs && totals.data && totals.data.total.requests > 0 && (
        <ModelRecentRequests model={model} filter={filter} range={range} />
      )}

      <ModelCode model={model} />
    </GatewayStack>
  );
};
