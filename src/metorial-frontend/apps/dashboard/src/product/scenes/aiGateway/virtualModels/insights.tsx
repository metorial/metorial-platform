import { renderWithLoader } from '@metorial/data-hooks';
import { MetricTile, MetricTileGrid } from '@metorial/metrics-page';
import { useAiGatewayVirtualModelInsights } from '@metorial/state';
import { Callout, OptionToggle, Spacer, Text, theme } from '@metorial/ui';
import { Box, Table } from '@metorial/ui-product';
import { RiGitMergeLine } from '@remixicon/react';
import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import { GatewayCodeTabs } from '../common/codeTabs';
import { GatewayEmptyState } from '../common/emptyState';
import { formatCount, formatDurationMs, formatPercent, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ModelChip } from '../common/modelChip';
import { ModelPicker } from '../common/pickers';
import type { VirtualModel } from './definition';
import { Mono } from './editor/styles';

let dayOptions = [7, 30, 90];

let Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
`;

let Baseline = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 380px;
  max-width: 100%;
`;

let ShareBar = styled.div`
  position: relative;
  width: 100%;
  min-width: 80px;
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: ${theme.colors.gray300};

  span {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 999px;
    background: ${theme.colors.blue800};
  }
`;

export let VirtualModelInsights = ({
  instanceId,
  virtualModel
}: {
  instanceId: string | null | undefined;
  virtualModel: VirtualModel;
}) => {
  let links = useGatewayLinks();
  let [days, setDays] = useState(7);
  let [baselineModel, setBaselineModel] = useState<string | null>(null);

  let insights = useAiGatewayVirtualModelInsights(instanceId, virtualModel.id, {
    days,
    baselineModel: baselineModel ?? undefined
  });

  let range = useMemo(() => {
    let to = new Date();
    return { from: new Date(to.getTime() - days * 24 * 60 * 60 * 1000), to };
  }, [days]);

  return (
    <>
      <Toolbar>
        <OptionToggle
          size="2"
          items={dayOptions.map(value => ({ id: String(value), label: `${value} Days` }))}
          value={String(days)}
          onChange={value => setDays(Number(value))}
        />
        <Baseline>
          <Text size="2" color="gray600" style={{ whiteSpace: 'nowrap' }}>
            Compare Against
          </Text>
          <div style={{ flex: 1, minWidth: 0 }}>
            <ModelPicker
              hideLabel
              label="Compare Against"
              size="2"
              placeholder={insights.data?.savings?.baselineModel ?? 'Most expensive target'}
              includeVirtualModels={false}
              value={baselineModel}
              onChange={setBaselineModel}
            />
          </div>
        </Baseline>
      </Toolbar>

      {virtualModel.warnings.map((warning, index) => (
        <React.Fragment key={index}>
          <Callout color="orange">{warning.message}</Callout>
          <Spacer height={12} />
        </React.Fragment>
      ))}

      {renderWithLoader({ insights })(({ insights }) => {
        let data = insights.data;
        let requests = data.routes.reduce((sum, route) => sum + route.requests, 0);
        let decision = data.decision;
        let savings = data.savings;

        if (!requests && !decision.calls) {
          return (
            <GatewayEmptyState
              icon={<RiGitMergeLine />}
              eyebrow={`Last ${days} days`}
              title="No requests yet"
              description={
                <>
                  Send a request with <Mono>model: "{virtualModel.slug}"</Mono> to any gateway
                  API. Insights show up here as soon as traffic arrives.
                </>
              }
              actions={
                <div style={{ width: 640, maxWidth: '100%', textAlign: 'left' }}>
                  <GatewayCodeTabs model={virtualModel.slug} />
                </div>
              }
            />
          );
        }

        let filter = { virtualModelId: [virtualModel.id] };

        return (
          <>
            <MetricTileGrid>
              <MetricTile
                title="Requests"
                value={formatCount(requests, { compact: true })}
                href={links.requestsFor(filter, range)}
              />
              <MetricTile
                title="Billed"
                value={formatUsd(data.billedUsd)}
                context="Including the decision model"
                href={links.usageFor(filter, range)}
              />
              <MetricTile
                title="Saved"
                value={savings?.priced ? formatUsd(savings.savedUsd) : '—'}
                context={
                  savings
                    ? savings.priced
                      ? `${formatPercent(savings.baselineUsd ? savings.savedUsd / savings.baselineUsd : 0)} vs. always ${savings.baselineModel}`
                      : `No price for ${savings.baselineModel}`
                    : 'No baseline model'
                }
              />
              <MetricTile
                title="Decision Cost"
                value={formatUsd(decision.costUsd)}
                context={
                  decision.calls
                    ? `${formatCount(decision.calls, { compact: true })} calls · ${formatPercent(decision.cached / decision.calls)} cached`
                    : 'No decision model calls'
                }
              />
              <MetricTile
                title="Decision Latency"
                value={formatDurationMs(decision.avgLatencyMs)}
                context={
                  decision.calls
                    ? `Average · ${formatPercent(decision.failed / decision.calls)} failed`
                    : 'No decision model calls'
                }
              />
              <MetricTile
                title="Failed Requests"
                value={formatCount(
                  data.routes.reduce((sum, route) => sum + route.failed, 0),
                  { compact: true }
                )}
                href={links.requestsFor({ ...filter, status: ['failed'] }, range)}
              />
            </MetricTileGrid>

            <Spacer height={20} />

            <Box
              title="Routes"
              description="Where requests went, by rule and model."
              noPadding
            >
              <Table
                headers={[
                  'Rule',
                  'Model',
                  'Requests',
                  'Share',
                  'Failed',
                  'Billed',
                  'Avg Duration'
                ]}
                data={data.routes.map(route => ({
                  href: links.requestsFor(
                    {
                      ...filter,
                      ...(route.ruleId
                        ? { ruleId: [`${virtualModel.id}:${route.ruleId}`] }
                        : {}),
                      ...(route.model ? { model: [route.model] } : {})
                    },
                    range
                  ),
                  data: [
                    <Mono key="rule">{route.ruleId ?? 'otherwise'}</Mono>,
                    route.model ? (
                      <ModelChip key="model" slug={route.model} link={false} />
                    ) : (
                      <Text key="model" size="2" color="gray600">
                        Not routed
                      </Text>
                    ),
                    formatCount(route.requests),
                    <ShareBar key="share" title={formatPercent(route.requests / requests)}>
                      <span style={{ width: `${(route.requests / requests) * 100}%` }} />
                    </ShareBar>,
                    formatCount(route.failed),
                    formatUsd(route.billedUsd),
                    formatDurationMs(route.avgTotalMs)
                  ]
                }))}
              />
            </Box>
          </>
        );
      })}
    </>
  );
};
