import { formatNumber, getChartColor } from '@metorial/chart';
import type { DashboardInstanceAgentTrackingUsageCoverageGetOutput } from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import { useFilterState } from '@metorial/data-list';
import { Paths } from '@metorial/frontend-config';
import { useAgentTrackingCoverage } from '@metorial/state';
import { Button, Callout, Flex, Text } from '@metorial/ui';
import { Box, FilterToolbar, Table } from '@metorial/ui-product';
import { useNow } from '@metorial/use-now';
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../lib/dataList';
import { formatDateTime } from './activity';
import {
  coverageEmptyText,
  coverageSetupClient,
  coverageView,
  formatReportedDay,
  gapsShownText,
  gapsTitle
} from './coverageSummary';
import { agentTrackingErrorFor, PrivacySettingsButton } from './errorState';
import { WithInfo } from './info';
import { useAgentTrackingIndividualsVisibility } from './privacy';
import {
  agentTrackingRangeFilter,
  defaultAgentTrackingRange,
  formatAgentTrackingRange,
  getBrowserTimeZone,
  hiddenIndividualsSpendRangeFilter,
  withQuery
} from './range';
import { Muted } from './sessionParts';
import { SplitPart, SplitTrack, Swatch } from './spendParts';

type Coverage = DashboardInstanceAgentTrackingUsageCoverageGetOutput;

let sendingColor = getChartColor('green');

let notSendingColor = getChartColor('orange');

let sendingInfo = 'Of the members with this tool on a device, how many sent usage from it.';

let installedInfo = 'Members with this tool on a device that runs Metorial Desktop.';

let withoutDesktopInfo =
  'Members who send usage from this tool, on a device that does not run Metorial Desktop.';

let ToolTrack = styled(SplitTrack)`
  width: 72px;
  height: 6px;
`;

let hiddenSendingInfo =
  'Members with usage from the tool in this range, whether or not it was found on their devices.';

let hidden = <Muted>Hidden</Muted>;

let none = <Muted>—</Muted>;

let DeviceSettingsButton = () => {
  let ctx = useInstanceContext();

  return (
    <Link
      to={Paths.organization.instance.devices(ctx.organization, ctx.project, ctx.instance)}
    >
      <Button size="2" variant="outline" as="span">
        Open Device Settings
      </Button>
    </Link>
  );
};

let SetupLink = ({ toolKey }: { toolKey: string }) => {
  let ctx = useInstanceContext();

  return (
    <Link
      to={withQuery(
        Paths.instance.agentTracking.setup(ctx.organization, ctx.project, ctx.instance),
        { client: coverageSetupClient(toolKey) }
      )}
    >
      <Button size="1" variant="outline" as="span">
        Set Up
      </Button>
    </Link>
  );
};

let SendingBar = ({ sending, installed }: { sending: number; installed: number }) => (
  <Flex align="center" gap={10}>
    <ToolTrack role="img" aria-label={`${sending} of ${installed} sending usage`}>
      {sending > 0 ? <SplitPart $color={sendingColor} $share={sending / installed} /> : null}
      {installed > sending ? (
        <SplitPart $color={notSendingColor} $share={(installed - sending) / installed} />
      ) : null}
    </ToolTrack>
    <Text as="span" size="2">
      {formatNumber(sending)}
    </Text>
  </Flex>
);

let LegendItem = ({ color, children }: { color: string; children: ReactNode }) => (
  <Flex gap={8} align="center">
    <Swatch $color={color} />
    <Text as="span" size="2">
      {children}
    </Text>
  </Flex>
);

let SendingHero = ({
  coverage,
  installed,
  sending,
  notSending
}: {
  coverage: Coverage;
  installed: number;
  sending: number;
  notSending: number;
}) => (
  <Box
    title={
      <WithInfo info={`${formatAgentTrackingRange(coverage.range)}. ${sendingInfo}`}>
        Members Sending Usage
      </WithInfo>
    }
  >
    <Flex direction="column" gap={14}>
      <Text as="span" size="8" weight="bold">
        {`${formatNumber(sending)} of ${formatNumber(installed)}`}
      </Text>

      <SplitTrack role="img" aria-label="Members sending and not sending usage">
        {sending > 0 ? <SplitPart $color={sendingColor} $share={sending / installed} /> : null}
        {notSending > 0 ? (
          <SplitPart $color={notSendingColor} $share={notSending / installed} />
        ) : null}
      </SplitTrack>

      <Flex gap={24} wrap="wrap">
        <LegendItem
          color={sendingColor}
        >{`${formatNumber(sending)} Sending Usage`}</LegendItem>
        {notSending > 0 ? (
          <LegendItem color={notSendingColor}>
            {`${formatNumber(notSending)} Not Sending Usage`}
          </LegendItem>
        ) : null}
      </Flex>

      {coverage.usageCapped ? (
        <Callout color="gray">
          Too many members to read in full; Sending Usage is a minimum.
        </Callout>
      ) : null}
    </Flex>
  </Box>
);

let NotSendingList = ({ gaps, now }: { gaps: NonNullable<Coverage['gaps']>; now: Date }) => (
  <Box title={gapsTitle(gaps.total)}>
    <Flex direction="column" gap={14}>
      <Table
        headers={['Member', 'Tool', 'Devices', 'Last Detected', '']}
        data={gaps.items.map(gap => ({
          data: [
            <Flex key="member" direction="column">
              <Text as="span" size="2" weight="medium">
                {gap.member.name}
              </Text>
              <Muted>{gap.member.email}</Muted>
            </Flex>,
            gap.toolName,
            gap.devices.map(device => device.name).join(', '),
            <Text key="last" as="span" size="2" wrap="nowrap">
              {formatDateTime(new Date(gap.lastDetectedAt), now)}
            </Text>,
            <SetupLink key="setup" toolKey={gap.toolKey} />
          ]
        }))}
      />

      {gaps.truncated ? <Muted>{gapsShownText(gaps.items.length, gaps.total)}</Muted> : null}
    </Flex>
  </Box>
);

let ByTool = ({ coverage }: { coverage: Coverage }) => (
  <Box title="By Tool">
    <Table
      headers={[
        'Tool',
        <WithInfo key="installed" info={installedInfo}>
          Installed
        </WithInfo>,
        <WithInfo key="sending" info={sendingInfo}>
          Sending Usage
        </WithInfo>,
        <WithInfo key="withoutDesktop" info={withoutDesktopInfo}>
          Without Desktop
        </WithInfo>,
        'Last Usage'
      ]}
      data={coverage.tools.map(tool => ({
        data: [
          <Text key="name" as="span" size="2" weight="medium">
            {tool.name}
          </Text>,
          tool.members === null ? hidden : formatNumber(tool.members),
          !tool.clientFamily ? (
            <Muted key="sending">Not Tracked</Muted>
          ) : tool.coveredMembers === null ? (
            hidden
          ) : tool.members ? (
            <SendingBar key="sending" sending={tool.coveredMembers} installed={tool.members} />
          ) : (
            none
          ),
          tool.reportingWithoutDetection === null ? (
            none
          ) : (
            <Muted key="withoutDesktop">{formatNumber(tool.reportingWithoutDetection)}</Muted>
          ),
          tool.lastReportedOn ? (
            <Text key="last" as="span" size="2" wrap="nowrap">
              {formatReportedDay(tool.lastReportedOn)}
            </Text>
          ) : (
            none
          )
        ]
      }))}
    />
  </Box>
);

let HiddenByTool = ({ coverage }: { coverage: Coverage }) => (
  <Box title="By Tool">
    <Table
      headers={[
        'Tool',
        <WithInfo key="installed" info={installedInfo}>
          Installed
        </WithInfo>,
        <WithInfo key="sending" info={hiddenSendingInfo}>
          Sending Usage
        </WithInfo>
      ]}
      data={coverage.tools.map(tool => ({
        data: [
          <Text key="name" as="span" size="2" weight="medium">
            {tool.name}
          </Text>,
          tool.members === null ? hidden : formatNumber(tool.members),
          !tool.clientFamily ? (
            <Muted key="sending">Not Tracked</Muted>
          ) : tool.sendingMembers === null ? (
            hidden
          ) : (
            formatNumber(tool.sendingMembers)
          )
        ]
      }))}
    />
  </Box>
);

let CoverageReport = ({ coverage }: { coverage: Coverage }) => {
  let now = useNow();
  let view = coverageView(coverage);

  return (
    <Flex direction="column" gap={20}>
      {view.kind == 'detection_off' || view.kind == 'no_detections' ? (
        <Callout color="gray" action={<DeviceSettingsButton />}>
          {coverageEmptyText(view.kind)}
        </Callout>
      ) : null}

      {view.kind == 'hidden' ? (
        <Callout color="gray" action={<PrivacySettingsButton />}>
          Names are hidden by the privacy settings.
        </Callout>
      ) : null}

      {view.kind == 'members' ? (
        <SendingHero
          coverage={coverage}
          installed={view.installed}
          sending={view.sending}
          notSending={view.notSending}
        />
      ) : null}

      {view.kind == 'members' && view.notSending > 0 && coverage.gaps ? (
        <NotSendingList gaps={coverage.gaps} now={now} />
      ) : null}

      {coverage.tools.length ? (
        view.kind == 'hidden' ? (
          <HiddenByTool coverage={coverage} />
        ) : (
          <ByTool coverage={coverage} />
        )
      ) : null}
    </Flex>
  );
};

let CoveragePage = ({
  instanceId,
  individualsHidden
}: {
  instanceId: string;
  individualsHidden: boolean;
}) => {
  let rangeFilter = individualsHidden
    ? hiddenIndividualsSpendRangeFilter
    : agentTrackingRangeFilter;
  let filters = useMemo(() => [rangeFilter.filter], [rangeFilter]);
  let { filterState, payload } = useFilterState({ filters });
  let range = rangeFilter.parse(payload.range)?.[0] ?? defaultAgentTrackingRange;
  let coverage = useAgentTrackingCoverage(instanceId, {
    range,
    timeZone: individualsHidden ? 'UTC' : getBrowserTimeZone()
  });

  return (
    <Flex direction="column" gap={20}>
      <FilterToolbar filters={filters} filterState={filterState} placeholder="Filter..." />

      {renderWithLoader(
        { coverage },
        { error: agentTrackingErrorFor(coverage) }
      )(({ coverage }) => (
        <CoverageReport coverage={coverage.data} />
      ))}
    </Flex>
  );
};

export let AgentTrackingCoverage = ({ instanceId }: { instanceId: string }) => {
  let { visibility, settings } = useAgentTrackingIndividualsVisibility();

  return renderWithLoader(
    { settings },
    { error: agentTrackingErrorFor(settings) }
  )(() => <CoveragePage instanceId={instanceId} individualsHidden={visibility == 'hidden'} />);
};
