import { col, createDataList, type TableColumn } from '@metorial/data-list';
import {
  organizationMembersLoader,
  useAiGatewayExports,
  useCreateFileLink,
  useCurrentOrganization
} from '@metorial/state';
import { Badge, Button, Flex, Text, toast, Tooltip } from '@metorial/ui';
import { RiDownload2Line } from '@remixicon/react';
import React, { useEffect, useMemo, useRef } from 'react';
import { formatBytes } from '../../../lib/formatBytes';
import { formatRelativeTime } from '../../../lib/formatDate';
import { useInstanceContext } from '../../../lib/dataList';
import { formatCount } from '../common/format';
import { GatewayStatusBadge } from '../common/statusBadge';
import {
  describeExportFilter,
  exportCreatedByLabel,
  exportFormatLabels,
  exportKindLabels,
  formatExportRange,
  type GatewayExport,
  isExportActive,
  summarizeExportFilter,
  summarizeExportShape
} from './exportFormat';

let pollIntervalMs = 3000;
let fileLinkTtlMs = 60 * 60 * 1000;

let useDownloadExport = () => {
  let createLink = useCreateFileLink();

  let download = async (instanceId: string, gatewayExport: GatewayExport) => {
    if (!gatewayExport.file) return;

    let target = window.open('', '_blank');
    let [link] = await createLink.mutate({
      instanceId,
      fileId: gatewayExport.file.id,
      expiresAt: new Date(Date.now() + fileLinkTtlMs)
    });

    if (!link) {
      target?.close();
      return;
    }

    if (target) target.location.href = link.url;
    else window.location.assign(link.url);
  };

  return { download, isLoading: createLink.isLoading };
};

let useExportPolling = (
  instanceId: string | null | undefined,
  exports: ReturnType<typeof useAiGatewayExports>
) => {
  let { download } = useDownloadExport();
  let items = exports.data?.items ?? [];
  let hasActive = items.some(item => isExportActive(item.status));
  let previous = useRef(new Map<string, GatewayExport['status']>());

  let refetchRef = useRef(exports.refetch);
  refetchRef.current = exports.refetch;

  useEffect(() => {
    if (!hasActive) return;

    let timer = setInterval(() => refetchRef.current(), pollIntervalMs);
    return () => clearInterval(timer);
  }, [hasActive]);

  useEffect(() => {
    for (let item of items) {
      let before = previous.current.get(item.id);

      if (before && isExportActive(before) && item.status == 'completed' && instanceId) {
        toast.success('Export ready', {
          description: `${exportKindLabels[item.kind]} · ${exportFormatLabels[item.format]}`,
          action: item.file
            ? { label: 'Download', onClick: () => void download(instanceId, item) }
            : undefined
        });
      }
      if (before && isExportActive(before) && item.status == 'failed') {
        toast.error('Export failed', { description: item.error ?? undefined });
      }

      previous.current.set(item.id, item.status);
    }
  }, [items]);
};

let useActorNames = () => {
  let organization = useCurrentOrganization();
  let members = organizationMembersLoader.use(
    organization.data?.id ? { organizationId: organization.data.id, limit: 100 } : null
  );

  return useMemo(() => {
    let names = new Map<string, string>();

    for (let member of members.data?.items ?? []) {
      names.set(member.actor.id, member.actor.name);
      names.set(member.actorId, member.actor.name);
      names.set(member.id, member.actor.name);
    }

    return names;
  }, [members.data]);
};

let CreatedBy = ({ gatewayExport }: { gatewayExport: GatewayExport }) => {
  let names = useActorNames();

  return <Text size="2">{exportCreatedByLabel(gatewayExport.createdBy, names)}</Text>;
};

let ExportStatus = ({ gatewayExport }: { gatewayExport: GatewayExport }) => {
  let detail =
    gatewayExport.status == 'completed'
      ? `${formatCount(gatewayExport.rows)} rows · ${formatBytes(gatewayExport.file?.fileSize ?? gatewayExport.bytes)}`
      : isExportActive(gatewayExport.status) && gatewayExport.rows > 0
        ? `${formatCount(gatewayExport.rows)} rows so far`
        : null;

  let badge = <GatewayStatusBadge status={gatewayExport.status} size="1" />;

  return (
    <Flex direction="column" gap={4} align="start">
      <Flex gap={6} align="center">
        {gatewayExport.status == 'failed' && gatewayExport.error ? (
          <Tooltip content={gatewayExport.error}>
            <span>{badge}</span>
          </Tooltip>
        ) : (
          badge
        )}
        {gatewayExport.truncated ? (
          <Tooltip content="The export hit the row limit and does not include every request.">
            <span>
              <Badge color="orange" size="1">
                Truncated
              </Badge>
            </span>
          </Tooltip>
        ) : null}
      </Flex>
      {detail ? (
        <Text size="1" color="gray600">
          {detail}
        </Text>
      ) : null}
    </Flex>
  );
};

let DownloadButton = ({ gatewayExport }: { gatewayExport: GatewayExport }) => {
  let ctx = useInstanceContext();
  let { download, isLoading } = useDownloadExport();
  let ready = gatewayExport.status == 'completed' && !!gatewayExport.file;

  if (!ready) return null;

  return (
    <div onClick={event => event.stopPropagation()}>
      <Button
        type="button"
        variant="outline"
        size="1"
        iconLeft={<RiDownload2Line />}
        loading={isLoading}
        onClick={() => ctx.instanceId && void download(ctx.instanceId, gatewayExport)}
      >
        Download
      </Button>
    </div>
  );
};

let columns: TableColumn<GatewayExport, {}>[] = [
  col.custom<GatewayExport>({
    id: 'kind',
    header: 'Export',
    render: gatewayExport => (
      <Flex direction="column" gap={4} align="start">
        <Flex gap={6} align="center">
          <Text size="2" weight="strong">
            {exportKindLabels[gatewayExport.kind]}
          </Text>
          <Badge color="gray" size="1">
            {exportFormatLabels[gatewayExport.format]}
          </Badge>
          {gatewayExport.includeContent ? (
            <Badge color="blue" size="1">
              Content
            </Badge>
          ) : null}
        </Flex>
        <Text size="1" color="gray600">
          {summarizeExportShape(gatewayExport)}
        </Text>
      </Flex>
    )
  }),
  col.text<GatewayExport>({
    id: 'range',
    header: 'Range',
    get: gatewayExport => formatExportRange(gatewayExport.from, gatewayExport.to)
  }),
  col.custom<GatewayExport>({
    id: 'filter',
    header: 'Filters',
    render: gatewayExport => {
      let lines = describeExportFilter(gatewayExport.filter);
      let summary = (
        <Text size="2" color={lines.length ? undefined : 'gray600'}>
          {summarizeExportFilter(gatewayExport.filter)}
        </Text>
      );

      return lines.length ? (
        <Tooltip
          content={
            <div>
              {lines.map(line => (
                <div key={line}>{line}</div>
              ))}
            </div>
          }
        >
          <span>{summary}</span>
        </Tooltip>
      ) : (
        summary
      );
    }
  }),
  col.custom<GatewayExport>({
    id: 'status',
    header: 'Status',
    render: gatewayExport => <ExportStatus gatewayExport={gatewayExport} />
  }),
  col.custom<GatewayExport>({
    id: 'createdBy',
    header: 'Created By',
    render: gatewayExport => <CreatedBy gatewayExport={gatewayExport} />
  }),
  col.text<GatewayExport>({
    id: 'expiresAt',
    header: 'Expires',
    get: gatewayExport => formatRelativeTime(gatewayExport.expiresAt)
  }),
  col.createdAt<GatewayExport>({ isDefault: false }),
  col.id<GatewayExport>({ header: 'Export ID' }),
  col.custom<GatewayExport>({
    id: 'download',
    header: '',
    render: gatewayExport => <DownloadButton gatewayExport={gatewayExport} />
  })
];

let ExportsDataList = createDataList('ai-gateway-exports', {
  hidePaginationWhenUnavailable: true
})
  .context(useInstanceContext)
  .paginated<GatewayExport>(({ ctx }) => {
    let exports = useAiGatewayExports(ctx.instanceId, { order: 'desc' });
    useExportPolling(ctx.instanceId, exports);
    return exports;
  })
  .columns(columns)
  .build();

export let ExportsList = ({ emptyState }: { emptyState: () => React.ReactNode }) => (
  <ExportsDataList emptyState={{ initial: emptyState }} />
);
