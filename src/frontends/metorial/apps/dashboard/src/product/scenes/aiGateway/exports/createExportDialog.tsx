import { Stepper } from '@metorial/explainer';
import { Paths } from '@metorial/frontend-config';
import { autoMetricsInterval, type MetricsQuery } from '@metorial/metrics-page';
import { useCreateAiGatewayExport } from '@metorial/state';
import {
  Button,
  Callout,
  Checkbox,
  Dialog,
  OptionToggle,
  Select,
  showModal,
  Spacer,
  Text,
  theme,
  toast
} from '@metorial/ui';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { ExportConditions } from './exportConditions';
import { useGatewayRange } from '../common/filter/range';
import { GatewayRangeToolbar } from '../common/filter/rangeToolbar';
import type { GatewayUsageFilter } from '../common/filter/types';
import {
  canIncludeContent,
  exportFormatLabels,
  exportGroupByLabels,
  exportIntervalLabels,
  formatExportName,
  formatExportRange,
  type GatewayExportFormat,
  type GatewayExportGroupBy,
  type GatewayExportInterval,
  type GatewayExportKind,
  isGroupByAllowed,
  maxActiveExports,
  summarizeExportFilter,
  toExportBody
} from './exportFormat';

let Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

let Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
`;

let KindCards = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
`;

let KindCard = styled.button<{ $selected: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 14px;
  text-align: left;
  cursor: pointer;
  border-radius: 10px;
  border: 1px solid
    ${({ $selected }) => ($selected ? theme.colors.blue900 : theme.colors.gray300)};
  box-shadow: ${({ $selected }) => ($selected ? `0 0 0 1px ${theme.colors.blue900}` : 'none')};
  background: ${({ $selected }) => ($selected ? theme.colors.blue250 : 'transparent')};

  &:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
`;

let ReviewList = styled.dl`
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 4px 14px;
  border-radius: 10px;
  background: ${theme.colors.gray200};

  > div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 0;
    border-bottom: 1px solid ${theme.colors.gray300};
  }

  > div:last-child {
    border-bottom: none;
  }

  dt {
    font-size: 14px;
    color: ${theme.colors.gray700};
  }

  dd {
    margin: 0;
    font-size: 14px;
    font-weight: 500;
    text-align: right;
    min-width: 0;
  }
`;

let none = 'none';

let groupByOrder: GatewayExportGroupBy[] = [
  'model',
  'provider',
  'provider_connection',
  'token',
  'consumer',
  'virtual_model',
  'rule',
  'source',
  'status',
  'error_code'
];

let intervalOrder: GatewayExportInterval[] = ['5m', '15m', '1h', '6h', '1d'];

export type CreateExportDialogOptions = {
  filter?: GatewayUsageFilter;
  range?: { from: Date; to: Date };
  kind?: GatewayExportKind;
};

let CreateExportForm = ({
  opts,
  close
}: {
  opts: CreateExportDialogOptions;
  close: () => void;
}) => {
  let access = useGatewayAccess();
  let location = useLocation();
  let navigate = useNavigate();
  let { organization, project, instance } = useInstanceContext();
  let create = useCreateAiGatewayExport();

  let config = access.config.data;
  let exportsPath = Paths.instance.aiGateway.exports(organization, project, instance);
  let onExportsPage = location.pathname.replace(/\/+$/, '') == exportsPath.replace(/\/+$/, '');
  let onUsagePage = /\/usage\/?$/.test(location.pathname);

  let [kind, setKind] = useState<GatewayExportKind>(
    opts.kind ?? (onUsagePage || !access.canReadLogs ? 'usage' : 'logs')
  );
  let [format, setFormat] = useState<GatewayExportFormat>('csv');
  let [step, setStep] = useState(0);
  let [filter, setFilter] = useState<GatewayUsageFilter>(opts.filter ?? {});
  let [limitToFilter, setLimitToFilter] = useState(Object.keys(opts.filter ?? {}).length > 0);
  let [groupBy, setGroupBy] = useState<GatewayExportGroupBy | null>(null);
  let [interval, setBucketInterval] = useState<GatewayExportInterval | null>(null);
  let [includeContent, setIncludeContent] = useState(false);
  let [query, setQuery] = useState<MetricsQuery>(() =>
    opts.range
      ? {
          range: { type: 'custom', from: opts.range.from, to: opts.range.to },
          interval: autoMetricsInterval
        }
      : { range: { type: 'preset', preset: '7d' }, interval: autoMetricsInterval }
  );

  let range = useGatewayRange(query, { retentionDays: config?.logRetentionDays });
  let logsDisabled = !access.canReadLogs;
  let effectiveKind = logsDisabled ? 'usage' : kind;
  let contentAllowed = canIncludeContent({ kind: effectiveKind, format });
  let effectiveFilter = limitToFilter ? filter : {};
  let exportName = formatExportName({
    kind: effectiveKind,
    groupBy: effectiveKind == 'usage' ? groupBy : null,
    from: range.from,
    to: range.to
  });

  let submit = async () => {
    let body = toExportBody({
      kind: effectiveKind,
      format,
      from: range.from,
      to: range.to,
      filter: effectiveFilter,
      groupBy,
      interval,
      includeContent
    });

    let [res] = await create.mutate({ instanceId: access.instanceId!, ...body });
    if (!res) return;

    toast.success('Export started', {
      description: 'The file is ready to download from Exports & Drains once it finishes.',
      action: onExportsPage
        ? undefined
        : { label: 'View Exports', onClick: () => navigate(exportsPath) }
    });
    close();
  };

  let cancelButton = (
    <Button
      type="button"
      variant="outline"
      size="2"
      disabled={create.isLoading}
      onClick={close}
    >
      Cancel
    </Button>
  );

  let backButton = (
    <Button
      type="button"
      variant="outline"
      size="2"
      disabled={create.isLoading}
      onClick={() => setStep(step - 1)}
    >
      Back
    </Button>
  );

  return (
    <>
      <Dialog.Title>New Export</Dialog.Title>
      <Dialog.Description>
        The file is ready to download from Exports & Drains once it finishes, and is kept for 7
        days. Up to {maxActiveExports} exports can run at once.
      </Dialog.Description>

      <Stepper
        variant="bars"
        currentStep={step}
        setCurrentStep={setStep}
        steps={[
          {
            title: 'What',
            render: () => (
              <>
                <Field>
                  <Text size="2" weight="strong">
                    What to export
                  </Text>
                  <KindCards>
                    <KindCard
                      type="button"
                      $selected={effectiveKind == 'logs'}
                      disabled={logsDisabled}
                      onClick={() => setKind('logs')}
                    >
                      <Text size="2" weight="strong">
                        Request Logs
                      </Text>
                      <Text size="1" color="gray600">
                        {logsDisabled ? 'Needs access to request logs' : 'One row per request'}
                      </Text>
                    </KindCard>
                    <KindCard
                      type="button"
                      $selected={effectiveKind == 'usage'}
                      onClick={() => setKind('usage')}
                    >
                      <Text size="2" weight="strong">
                        Usage
                      </Text>
                      <Text size="1" color="gray600">
                        Requests, tokens and cost, optionally grouped
                      </Text>
                    </KindCard>
                  </KindCards>
                </Field>

                <Spacer size={16} />

                <OptionToggle
                  label="File Format"
                  size="2"
                  value={format}
                  onChange={value => setFormat(value as GatewayExportFormat)}
                  items={(['csv', 'jsonl'] as const).map(id => ({
                    id,
                    label: exportFormatLabels[id]
                  }))}
                />

                {effectiveKind == 'usage' ? (
                  <>
                    <Spacer size={16} />
                    <Grid>
                      <Select
                        label="Group By"
                        size="2"
                        value={groupBy ?? none}
                        onChange={value =>
                          setGroupBy(value == none ? null : (value as GatewayExportGroupBy))
                        }
                        items={[
                          { id: none, label: 'No Grouping' },
                          ...groupByOrder.map(id => ({
                            id,
                            label: exportGroupByLabels[id],
                            disabled: !isGroupByAllowed(id, interval)
                          }))
                        ]}
                      />
                      <Select
                        label="Break Down Over Time"
                        size="2"
                        value={interval ?? none}
                        onChange={value => {
                          let next = value == none ? null : (value as GatewayExportInterval);
                          setBucketInterval(next);
                          if (groupBy && !isGroupByAllowed(groupBy, next)) setGroupBy(null);
                        }}
                        items={[
                          { id: none, label: 'Totals for the Range' },
                          ...intervalOrder.map(id => ({
                            id,
                            label: exportIntervalLabels[id]
                          }))
                        ]}
                      />
                    </Grid>
                    {interval ? (
                      <>
                        <Spacer size={6} />
                        <Text size="1" color="gray600">
                          One row per time bucket (UTC). Status and error code can't be used as
                          the group with an interval.
                        </Text>
                      </>
                    ) : null}
                  </>
                ) : contentAllowed ? (
                  <>
                    <Spacer size={16} />
                    <Checkbox
                      label="Include Prompts and Responses"
                      checked={includeContent}
                      onCheckedChange={setIncludeContent}
                    />
                    {includeContent && config && !config.settings.contentLogging.enabled ? (
                      <>
                        <Spacer size={10} />
                        <Callout color="gray" size="1">
                          Content logging is off for this instance, so most rows will have no
                          content.
                        </Callout>
                      </>
                    ) : null}
                  </>
                ) : null}

                <Spacer size={16} />

                <Dialog.Actions>
                  {cancelButton}
                  <Button type="button" size="2" onClick={() => setStep(1)}>
                    Continue
                  </Button>
                </Dialog.Actions>
              </>
            )
          },
          {
            title: 'Scope',
            render: () => (
              <>
                <Field>
                  <Text size="2" weight="strong">
                    Period
                  </Text>
                  <GatewayRangeToolbar
                    value={query}
                    onChange={setQuery}
                    retentionDays={config?.logRetentionDays}
                    hideInterval
                    size="2"
                  />
                  <Text size="1" color="gray600">
                    {formatExportRange(range.from, range.to)}
                    {effectiveKind == 'logs'
                      ? '. Requests older than your log retention are not included.'
                      : ''}
                  </Text>
                </Field>

                <Spacer size={16} />

                <OptionToggle
                  label="Which Requests"
                  size="2"
                  value={limitToFilter ? 'only' : 'all'}
                  onChange={value => setLimitToFilter(value == 'only')}
                  items={[
                    { id: 'all', label: 'All Requests' },
                    { id: 'only', label: 'Only Matching…' }
                  ]}
                />

                {limitToFilter ? (
                  <>
                    <Spacer size={10} />
                    <ExportConditions value={filter} onChange={setFilter} />
                  </>
                ) : null}

                <Spacer size={16} />

                <Dialog.Actions>
                  {backButton}
                  <Button type="button" size="2" onClick={() => setStep(2)}>
                    Continue
                  </Button>
                </Dialog.Actions>
              </>
            )
          },
          {
            title: 'Review',
            render: () => (
              <>
                <ReviewList>
                  <div>
                    <dt>Data</dt>
                    <dd>
                      {effectiveKind == 'logs'
                        ? 'Request Logs'
                        : groupBy
                          ? `Usage by ${exportGroupByLabels[groupBy]}`
                          : 'Usage'}
                      {interval ? `, ${exportIntervalLabels[interval].toLowerCase()}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>Period</dt>
                    <dd>{formatExportRange(range.from, range.to)}</dd>
                  </div>
                  <div>
                    <dt>Requests</dt>
                    <dd>
                      {summarizeExportFilter({
                        tokenId: [],
                        consumerId: [],
                        model: [],
                        virtualModelId: [],
                        ruleId: [],
                        provider: [],
                        providerConnectionId: [],
                        status: [],
                        source: [],
                        ...effectiveFilter
                      } as Parameters<typeof summarizeExportFilter>[0])}
                    </dd>
                  </div>
                  <div>
                    <dt>Format</dt>
                    <dd>
                      {exportFormatLabels[format]}
                      {effectiveKind == 'logs' && contentAllowed && includeContent
                        ? ', with content'
                        : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>Name</dt>
                    <dd>{exportName}</dd>
                  </div>
                </ReviewList>

                <Spacer size={12} />

                <create.RenderError />

                <Spacer size={16} />

                <Dialog.Actions>
                  {backButton}
                  <Button
                    type="button"
                    size="2"
                    loading={create.isLoading}
                    onClick={() => void submit()}
                  >
                    Start Export
                  </Button>
                </Dialog.Actions>
              </>
            )
          }
        ]}
      />
    </>
  );
};

export let showCreateExportDialog = (opts: CreateExportDialogOptions = {}) => {
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={640}>
      <CreateExportForm opts={opts} close={close} />
    </Dialog.Wrapper>
  ));
};
