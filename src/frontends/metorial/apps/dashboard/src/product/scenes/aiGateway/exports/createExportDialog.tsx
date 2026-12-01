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
  toast
} from '@metorial/ui';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { GatewayFilterBar } from '../common/filter/filterBar';
import { useGatewayRange } from '../common/filter/range';
import { GatewayRangeToolbar } from '../common/filter/rangeToolbar';
import type { GatewayUsageFilter } from '../common/filter/types';
import {
  canIncludeContent,
  exportFormatLabels,
  exportGroupByLabels,
  exportIntervalLabels,
  formatExportRange,
  type GatewayExportFormat,
  type GatewayExportGroupBy,
  type GatewayExportInterval,
  type GatewayExportKind,
  isGroupByAllowed,
  maxActiveExports,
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
  let [filter, setFilter] = useState<GatewayUsageFilter>(opts.filter ?? {});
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

  let submit = async () => {
    let body = toExportBody({
      kind: effectiveKind,
      format,
      from: range.from,
      to: range.to,
      filter,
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

  return (
    <>
      <Dialog.Title>New Export</Dialog.Title>
      <Dialog.Description>
        Writes a file in the background. Exports are deleted after 7 days, and up to{' '}
        {maxActiveExports} can run at once.
      </Dialog.Description>

      <Grid>
        <OptionToggle
          label="Data"
          size="2"
          fullWidth
          value={effectiveKind}
          onChange={value => setKind(value as GatewayExportKind)}
          items={[
            {
              id: 'logs',
              label: 'Request Logs',
              disabled: logsDisabled,
              tooltip: logsDisabled
                ? 'Exporting logs needs access to request logs.'
                : undefined
            },
            { id: 'usage', label: 'Usage' }
          ]}
        />

        <OptionToggle
          label="Format"
          size="2"
          fullWidth
          value={format}
          onChange={value => setFormat(value as GatewayExportFormat)}
          items={(['csv', 'jsonl'] as const).map(id => ({
            id,
            label: exportFormatLabels[id]
          }))}
        />
      </Grid>

      <Spacer size={16} />

      <Field>
        <Text size="2" weight="strong">
          Range
        </Text>
        <GatewayRangeToolbar
          value={query}
          onChange={setQuery}
          retentionDays={config?.logRetentionDays}
          hideInterval
          size="2"
        />
        <Text size="1" color="gray600">
          {formatExportRange(range.from, range.to)}. Only requests still within log retention
          are exported.
        </Text>
      </Field>

      <Spacer size={16} />

      <Field>
        <Text size="2" weight="strong">
          Filter
        </Text>
        <GatewayFilterBar value={filter} onChange={setFilter} size="2" />
      </Field>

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
              label="Interval"
              size="2"
              value={interval ?? none}
              onChange={value => {
                let next = value == none ? null : (value as GatewayExportInterval);
                setBucketInterval(next);
                if (groupBy && !isGroupByAllowed(groupBy, next)) setGroupBy(null);
              }}
              items={[
                { id: none, label: 'Totals for the Range' },
                ...intervalOrder.map(id => ({ id, label: exportIntervalLabels[id] }))
              ]}
            />
          </Grid>
          {interval ? (
            <>
              <Spacer size={6} />
              <Text size="1" color="gray600">
                One row per time bucket (UTC). Status and error code can't be used as the group
                with an interval.
              </Text>
            </>
          ) : null}
        </>
      ) : null}

      {effectiveKind == 'logs' ? (
        <>
          <Spacer size={16} />
          <Checkbox
            label="Include Prompts and Responses"
            description={
              contentAllowed
                ? 'Adds stored request and response bodies to each row, where content logging kept them.'
                : 'Only available for JSONL exports.'
            }
            checked={contentAllowed && includeContent}
            disabled={!contentAllowed}
            onCheckedChange={setIncludeContent}
          />
          {contentAllowed &&
          includeContent &&
          config &&
          !config.settings.contentLogging.enabled ? (
            <>
              <Spacer size={10} />
              <Callout color="gray" size="1">
                Content logging is off for this instance, so most rows will have no content.
              </Callout>
            </>
          ) : null}
        </>
      ) : null}

      <Spacer size={16} />

      <create.RenderError />

      <Dialog.Actions>
        <Button
          type="button"
          variant="outline"
          size="2"
          disabled={create.isLoading}
          onClick={close}
        >
          Cancel
        </Button>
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
  );
};

export let showCreateExportDialog = (opts: CreateExportDialogOptions = {}) => {
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={640}>
      <CreateExportForm opts={opts} close={close} />
    </Dialog.Wrapper>
  ));
};
