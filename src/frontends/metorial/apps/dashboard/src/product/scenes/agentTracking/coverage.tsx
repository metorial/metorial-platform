import { formatNumber } from '@metorial/chart';
import type { DashboardInstanceAgentTrackingUsageCoverageGetOutput } from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import { useFilterState } from '@metorial/data-list';
import { Paths } from '@metorial/frontend-config';
import { MetricsSummary } from '@metorial/metrics-page';
import { useAgentTrackingCoverage } from '@metorial/state';
import { Button, Callout, Flex, Text } from '@metorial/ui';
import { Box, FilterToolbar, Table } from '@metorial/ui-product';
import { useNow } from '@metorial/use-now';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useInstanceContext } from '../../lib/dataList';
import { formatDateTime } from './activity';
import {
  coverageEmptyText,
  coverageSetupClient,
  coverageUnitText,
  coveredShare,
  formatReportedDay,
  formatShare,
  gapsEmptyText,
  withheldText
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

type Coverage = DashboardInstanceAgentTrackingUsageCoverageGetOutput;

let detectionNote =
  'Metorial Desktop reports the AI tools it finds on each device. Usage from members who do not have the tool detected, such as through an ingestion key on a server, is counted under Reporting Without Detection. Claude Code inside Claude Desktop reports as Claude Code, so a member with only Claude Desktop detected shows under Claude Code as Reporting Without Detection.';

let notTracked = <Muted>Not tracked by Agent Usage</Muted>;

let countOrWithheld = (value: number | null) =>
  value === null ? <Muted>Hidden</Muted> : formatNumber(value);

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

let SummaryBox = ({ coverage }: { coverage: Coverage }) => {
  let summary = coverage.summary;
  let withheld = summary.trackedMembers === null;

  return (
    <Box
      title={<WithInfo info={detectionNote}>Coverage</WithInfo>}
      description={formatAgentTrackingRange(coverage.range)}
    >
      <Flex direction="column" gap={16}>
        <MetricsSummary
          columns={4}
          items={[
            {
              id: 'tracked',
              label: 'Members With Tracked Tools',
              value: countOrWithheld(summary.trackedMembers)
            },
            {
              id: 'covered',
              label: 'Covered',
              value: formatShare(coveredShare(summary)),
              sub:
                summary.coveredMembers === null || summary.trackedMembers === null
                  ? undefined
                  : `${formatNumber(summary.coveredMembers)} of ${formatNumber(summary.trackedMembers)} members`
            },
            {
              id: 'gaps',
              label: 'Not Covered',
              value: countOrWithheld(summary.membersWithGaps)
            },
            {
              id: 'undetected',
              label: 'Reporting Without Detection',
              value: countOrWithheld(summary.reportingWithoutDetection)
            }
          ]}
        />

        <Text size="2" color="gray600">
          {coverageUnitText}
        </Text>

        {withheld ? (
          <Callout color="gray" action={<PrivacySettingsButton />}>
            {withheldText(coverage.minGroupUsers)}
          </Callout>
        ) : null}

        {coverage.detectionEnabled ? null : (
          <Callout color="gray">{coverageEmptyText(coverage)}</Callout>
        )}

        {coverage.usageCapped ? (
          <Callout color="gray">
            More members sent usage from one tool than Coverage reads, so Covered counts are
            lower bounds and some members listed as not covered may report usage.
          </Callout>
        ) : null}
      </Flex>
    </Box>
  );
};

let ToolsBox = ({ coverage }: { coverage: Coverage }) => (
  <Box
    title="Tools"
    description="Each AI tool found on a device or reporting usage, in members."
  >
    <Flex direction="column" gap={16}>
      <Table
        headers={[
          'Tool',
          'Detected For',
          'Covered',
          'Not Covered',
          'Reporting Without Detection',
          'Last Reported'
        ]}
        data={coverage.tools.map(tool => {
          let tracked = !!tool.clientFamily;

          return {
            data: [
              <Text key="name" as="span" size="2" weight="medium">
                {tool.name}
              </Text>,
              countOrWithheld(tool.members),
              tracked ? countOrWithheld(tool.coveredMembers) : notTracked,
              tracked ? countOrWithheld(tool.gaps) : <Muted>—</Muted>,
              tracked ? countOrWithheld(tool.reportingWithoutDetection) : <Muted>—</Muted>,
              tool.lastReportedOn ? (
                <Text key="last" as="span" size="2" wrap="nowrap">
                  {formatReportedDay(tool.lastReportedOn)}
                </Text>
              ) : (
                <Muted key="last">—</Muted>
              )
            ]
          };
        })}
      />

      {coverage.individualsHidden && coverage.tools.some(tool => tool.members === null) ? (
        <Text size="2" color="gray600">
          {withheldText(coverage.minGroupUsers)}
        </Text>
      ) : null}
    </Flex>
  </Box>
);

let GapsBox = ({ coverage, now }: { coverage: Coverage; now: Date }) => {
  let ctx = useInstanceContext();

  if (!coverage.gaps) {
    return (
      <Box title="Not Covered">
        <Callout color="gray" action={<PrivacySettingsButton />}>
          This organization hides individual members in Agent Usage, so only the counts per
          tool are shown above.
        </Callout>
      </Box>
    );
  }

  return (
    <Box
      title="Not Covered"
      description="Members with an AI tool installed who sent no usage from it in this range. Their spend is not in Agent Usage until the tool is set up."
      rightActions={
        <Link
          to={Paths.instance.agentTracking.setup(ctx.organization, ctx.project, ctx.instance)}
        >
          <Button size="2" variant="outline" as="span">
            Open Setup
          </Button>
        </Link>
      }
    >
      <Flex direction="column" gap={16}>
        {coverage.gaps.items.length ? (
          <Table
            headers={['Member', 'Tool', 'Devices', 'Last Detected', '']}
            data={coverage.gaps.items.map(gap => ({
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
        ) : (
          <Text size="2" color="gray600">
            {gapsEmptyText(coverage.summary)}
          </Text>
        )}

        {coverage.gaps.truncated ? (
          <Callout color="gray">
            {`${formatNumber(coverage.gaps.total)} member and tool pairs are not covered; the ${formatNumber(coverage.gaps.items.length)} detected most recently are listed.`}
          </Callout>
        ) : null}
      </Flex>
    </Box>
  );
};

let CoverageReport = ({ coverage }: { coverage: Coverage }) => {
  let now = useNow();

  if (!coverage.tools.length) {
    return (
      <Box title="Coverage" description={formatAgentTrackingRange(coverage.range)}>
        <Text size="2" color="gray600">
          {coverageEmptyText(coverage)}
        </Text>
      </Box>
    );
  }

  return (
    <Flex direction="column" gap={20}>
      <SummaryBox coverage={coverage} />
      <ToolsBox coverage={coverage} />
      <GapsBox coverage={coverage} now={now} />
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
      <Flex direction="column" gap={8}>
        <FilterToolbar filters={filters} filterState={filterState} placeholder="Filter..." />

        {individualsHidden ? (
          <Text size="1" color="gray600">
            While individuals are hidden, Coverage counts whole UTC days up to yesterday.
          </Text>
        ) : null}
      </Flex>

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
