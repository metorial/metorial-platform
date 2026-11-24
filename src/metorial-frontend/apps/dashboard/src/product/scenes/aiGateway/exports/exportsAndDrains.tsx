import { PageHeader } from '@metorial/layout';
import { Button, Tabs } from '@metorial/ui';
import { RiAddLine, RiDownload2Line } from '@remixicon/react';
import { useSearchParams } from 'react-router-dom';
import { useGatewayAccess } from '../common/access';
import { GatewayEmptyState } from '../common/emptyState';
import { AddDrainButton, DrainsList } from '../drains/drainsList';
import { showCreateExportDialog } from './createExportDialog';
import { ExportsList } from './exportsList';

type Tab = 'exports' | 'drains';

let tabParam = 'tab';

let NewExportButton = () => (
  <Button size="2" iconLeft={<RiAddLine />} onClick={() => showCreateExportDialog()}>
    New Export
  </Button>
);

export let GatewayExportsAndDrains = () => {
  let access = useGatewayAccess();
  let [params, setParams] = useSearchParams();

  let tabs = [
    ...(access.exports === true ? [{ id: 'exports' as const, label: 'Exports' }] : []),
    ...(access.logDrains === true ? [{ id: 'drains' as const, label: 'Log Drains' }] : [])
  ];

  let requested = params.get(tabParam) as Tab | null;
  let current = tabs.find(tab => tab.id == requested)?.id ?? tabs[0]?.id ?? 'exports';

  let setTab = (id: string) =>
    setParams(
      previous => {
        let next = new URLSearchParams(previous);
        next.set(tabParam, id);
        next.delete('before');
        next.delete('after');
        return next;
      },
      { replace: true }
    );

  let actions =
    current == 'exports' ? (
      <NewExportButton />
    ) : access.canWrite && access.instanceId ? (
      <AddDrainButton instanceId={access.instanceId} />
    ) : null;

  return (
    <>
      <PageHeader
        title="Exports & Drains"
        description="Download gateway data, or stream request logs to your own observability and data tools."
        actions={actions}
      />

      {tabs.length > 1 ? <Tabs current={current} tabs={tabs} action={setTab} /> : null}

      {current == 'exports' ? (
        <ExportsList
          emptyState={() => (
            <GatewayEmptyState
              icon={<RiDownload2Line />}
              title="No exports yet"
              description="Export request logs or usage for a date range as CSV or JSONL. Files are kept for 7 days. You can also start an export from Usage or Requests with their current filters."
              actions={<NewExportButton />}
            />
          )}
        />
      ) : access.instanceId ? (
        <DrainsList instanceId={access.instanceId} canWrite={access.canWrite} />
      ) : null}
    </>
  );
};
