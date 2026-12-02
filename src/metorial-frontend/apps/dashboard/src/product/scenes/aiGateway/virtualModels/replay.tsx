import { Paths } from '@metorial/frontend-config';
import { useAiGatewayVirtualModel, useReplayAiGatewayVirtualModel } from '@metorial/state';
import {
  Button,
  Callout,
  OptionToggle,
  Select,
  Skeleton,
  Spacer,
  Text,
  theme,
  toast
} from '@metorial/ui';
import { RiHistoryLine } from '@remixicon/react';
import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { GatewayCodeTabs } from '../common/codeTabs';
import { GatewayEmptyState } from '../common/emptyState';
import { useGatewayLinks, useRequestPanelParam, withGatewayQuery } from '../common/links';
import { RequestPanel } from '../requests/requestPanel';
import { toDefinitionJson, type VirtualModel } from './definition';
import { useVirtualModelDraft } from './draft';
import { Mono } from './editor/styles';
import {
  groupRouteShifts,
  replayStoreKey,
  storeReplay,
  summarizeReplay,
  useStoredReplay
} from './replayResult';
import { ReplayResultsList, ReplaySummaryCard, RouteShifts } from './replayResults';
import { showSaveDefinitionDialog } from './saveDialog';

let limits = [10, 20, 50];

let defaultLimit = 20;

let loadingRows = 4;

let Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 12px 10px 16px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
  background: ${theme.colors.gray100};
`;

let ToolbarSlot = styled.div<{ $width?: number }>`
  flex: none;
  width: ${p => (p.$width ? `${p.$width}px` : 'auto')};
`;

let ToolbarEnd = styled.div`
  margin-left: auto;
`;

let Content = styled.div<{ $dimmed?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 20px;
  opacity: ${p => (p.$dimmed ? 0.55 : 1)};
  transition: opacity 0.15s ease;
`;

let Intro = styled.div`
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
  background: ${theme.colors.background};
`;

let IntroTitle = styled.div`
  font-size: 16px;
  font-weight: 600;
  color: ${theme.colors.foreground};
`;

let Steps = styled.ol`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 20px;
  margin: 0;
  padding: 0;
  list-style: none;
`;

let Step = styled.li`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

let StepNumber = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-bottom: 4px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 50%;
  font-size: 12px;
  font-weight: 500;
  color: ${theme.colors.gray700};
`;

let IntroFooter = styled.div`
  padding-top: 14px;
  border-top: 1px solid ${theme.colors.gray300};
`;

let LoadingCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
`;

let SkeletonBlock = styled.div<{ $height: number }>`
  height: ${p => p.$height}px;
`;

let SaveBar = styled.div`
  position: sticky;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid ${theme.colors.gray500};
  border-radius: 12px;
  background: ${theme.colors.background};
`;

let SaveBarActions = styled.div`
  display: flex;
  gap: 8px;
  margin-left: auto;
`;

let pluralize = (count: number, word: string) => `${count} ${word}${count == 1 ? '' : 's'}`;

export let VirtualModelReplay = ({ virtualModel }: { virtualModel: VirtualModel }) => {
  let access = useGatewayAccess();
  let { organization, project, instance } = useInstanceContext();
  let links = useGatewayLinks();
  let navigate = useNavigate();
  let instanceId = access.instanceId;

  let draft = useVirtualModelDraft(instanceId, virtualModel);
  let replay = useReplayAiGatewayVirtualModel();
  let loader = useAiGatewayVirtualModel(instanceId, virtualModel.id);
  let updateMutator = loader.useUpdateMutator();
  let [requestId, setRequestId] = useRequestPanelParam();

  let storeKey = instanceId ? replayStoreKey(instanceId, virtualModel.id) : null;
  let stored = useStoredReplay(storeKey);

  let [limit, setLimit] = useState(stored?.limit ?? defaultLimit);
  let [source, setSource] = useState<'draft' | 'live'>(draft.isDirty ? 'draft' : 'live');
  let [shiftFilter, setShiftFilter] = useState<string | null>(null);

  let effectiveSource = draft.isDirty ? source : 'live';
  let contentLogging = access.config.data?.settings.contentLogging.enabled;
  let canReplay = access.canReadLogs === true;
  let canWrite = access.canWrite === true;
  let liveNumber = draft.liveVersion?.number ?? 0;

  let liveJson = useMemo(() => toDefinitionJson(draft.liveInput), [draft.liveInput]);
  let draftJson = useMemo(
    () => (draft.isDirty ? toDefinitionJson(draft.definitionInput) : null),
    [draft.isDirty, draft.definitionInput]
  );
  let selectedJson = effectiveSource == 'draft' && draftJson ? draftJson : liveJson;

  let output = stored?.output ?? null;
  let summary = useMemo(() => (output ? summarizeReplay(output) : null), [output]);
  let shifts = useMemo(() => (output ? groupRouteShifts(output.results) : []), [output]);

  let ranAgainst = !stored
    ? null
    : stored.definitionJson == draftJson
      ? 'draft'
      : stored.definitionJson == liveJson
        ? 'live'
        : 'earlier';
  let isStale = !!stored && stored.definitionJson != selectedJson;
  let targetLabel =
    ranAgainst == 'draft'
      ? 'your draft'
      : ranAgainst == 'live'
        ? `v${liveNumber}`
        : 'an earlier draft';
  let targetColumn =
    ranAgainst == 'draft'
      ? 'Draft Routes To'
      : ranAgainst == 'live'
        ? `v${liveNumber} Routes To`
        : 'Replay Routes To';

  let run = async () => {
    if (!instanceId || !storeKey) return;

    let definitionJson = selectedJson;
    let [result] = await replay.mutate({
      instanceId,
      virtualModelId: virtualModel.id,
      limit,
      ...(effectiveSource == 'draft' ? { definition: draft.definitionInput } : {})
    });
    if (!result) return;

    setShiftFilter(null);
    storeReplay(storeKey, { output: result, definitionJson, limit, ranAt: new Date() });
  };

  let save = () =>
    showSaveDefinitionDialog({
      live: draft.liveInput,
      draft: draft.definitionInput,
      nextVersion: liveNumber + 1,
      onSave: async () => {
        let [result, error] = await updateMutator.mutate({
          definition: draft.definitionInput
        });
        if (!result) return { ok: false, message: error?.data.message };

        await loader.refetch();
        draft.afterSave();
        toast.success(`Saved as v${result.currentVersion?.number ?? liveNumber + 1}`);
        return { ok: true };
      }
    });

  let openTest = (inferenceLogId: string) =>
    navigate(
      withGatewayQuery(links.virtualModelHref(virtualModel.id, 'test'), {
        from: inferenceLogId
      })
    );

  let staleMessage =
    ranAgainst == 'live' && effectiveSource == 'draft'
      ? `These results are for v${liveNumber}. Run Replay again to see what your draft changes.`
      : ranAgainst == 'draft' && effectiveSource == 'live'
        ? `These results are for your draft. Run Replay again to check v${liveNumber}.`
        : 'Your draft changed after this replay ran. Run it again to refresh the results.';

  let showSaveBar =
    canWrite &&
    draft.isDirty &&
    ranAgainst == 'draft' &&
    !isStale &&
    !replay.isLoading &&
    !!summary?.total;

  let saveMessage = !summary
    ? null
    : summary.failed
      ? `${pluralize(summary.failed, 'request')} couldn't be routed with your draft. Check the rules before you save.`
      : summary.changed
        ? `Saving makes these routing changes live for every request to ${virtualModel.slug}.`
        : `Your draft routes these requests the same way as v${liveNumber}.`;

  let body = (() => {
    if (replay.isLoading) {
      return (
        <LoadingCard aria-busy>
          <Text size="2" color="gray600">
            Replaying the last {limit} requests…
          </Text>
          {Array.from({ length: loadingRows }, (_, index) => (
            <Skeleton key={index} active>
              <SkeletonBlock $height={index == 0 ? 56 : 40} />
            </Skeleton>
          ))}
        </LoadingCard>
      );
    }

    if (!stored || !summary || !output) {
      return (
        <Intro>
          <div>
            <IntroTitle>
              {effectiveSource == 'draft'
                ? 'See where your draft would send real traffic'
                : `See how v${liveNumber} routes real traffic`}
            </IntroTitle>
            <Text size="2" color="gray600">
              {draft.isDirty
                ? 'Replays recent requests through your unsaved draft and compares the result with how each request was routed when it arrived.'
                : `Replays recent requests through v${liveNumber} and compares the result with how each request was routed when it arrived. Edit the definition to replay a draft.`}
            </Text>
          </div>

          <Steps>
            <Step>
              <StepNumber>1</StepNumber>
              <Text size="2" weight="strong">
                Pick Real Traffic
              </Text>
              <Text size="2" color="gray600">
                Takes the most recent requests to <Mono>{virtualModel.slug}</Mono> that were
                logged with content.
              </Text>
            </Step>
            <Step>
              <StepNumber>2</StepNumber>
              <Text size="2" weight="strong">
                Route Them Again
              </Text>
              <Text size="2" color="gray600">
                Runs each request through the rules. No completions are generated.
              </Text>
            </Step>
            <Step>
              <StepNumber>3</StepNumber>
              <Text size="2" weight="strong">
                Compare
              </Text>
              <Text size="2" color="gray600">
                Shows which requests land on a different rule or model, and why.
              </Text>
            </Step>
          </Steps>

          <IntroFooter>
            <Text size="1" color="gray600">
              The decision model only runs when a request's logged signals can't be reused, so
              most replays cost nothing.
            </Text>
          </IntroFooter>
        </Intro>
      );
    }

    if (!summary.total) {
      return contentLogging === false ? (
        <GatewayEmptyState
          compact
          icon={<RiHistoryLine />}
          title="No logged requests to replay"
          description={
            <>
              None of the recent requests to <Mono>{virtualModel.slug}</Mono> were logged with
              content. Turn on content logging, send some traffic, then run Replay again.
            </>
          }
        />
      ) : (
        <Content>
          <GatewayEmptyState
            compact
            icon={<RiHistoryLine />}
            title="Waiting for traffic"
            description={
              <>
                Replay works once requests to <Mono>{virtualModel.slug}</Mono> are logged with
                content. Send one with the snippet below, then run Replay again.
              </>
            }
          />
          <GatewayCodeTabs model={virtualModel.slug} />
        </Content>
      );
    }

    return (
      <Content $dimmed={isStale}>
        <ReplaySummaryCard summary={summary} targetLabel={targetLabel} ranAt={stored.ranAt} />

        {shifts.length > 0 && (
          <RouteShifts shifts={shifts} active={shiftFilter} onSelect={setShiftFilter} />
        )}

        <ReplayResultsList
          key={stored.ranAt.getTime()}
          results={output.results}
          summary={summary}
          shifts={shifts}
          shiftFilter={shiftFilter}
          onClearShift={() => setShiftFilter(null)}
          targetColumn={targetColumn}
          onOpenRequest={setRequestId}
          onOpenTest={openTest}
        />
      </Content>
    );
  })();

  return (
    <>
      {contentLogging === false && (
        <>
          <Callout
            color="orange"
            action={
              <Link to={Paths.instance.aiGateway.settings(organization, project, instance)}>
                <Button as="span" size="2" variant="outline">
                  Open Settings
                </Button>
              </Link>
            }
          >
            Content logging is off, so new requests can't be replayed. Turn it on in gateway
            settings to replay future traffic.
          </Callout>
          <Spacer height={16} />
        </>
      )}

      {!canReplay && (
        <>
          <Callout color="gray">You need access to request logs to replay traffic.</Callout>
          <Spacer height={16} />
        </>
      )}

      <Toolbar>
        <Text as="span" size="2" color="gray700">
          Replay
        </Text>
        {draft.isDirty ? (
          <ToolbarSlot>
            <OptionToggle
              size="2"
              ariaLabel="Definition to replay"
              itemMinWidth={0}
              items={[
                { id: 'draft', label: 'Draft' },
                { id: 'live', label: `v${liveNumber}` }
              ]}
              value={effectiveSource}
              onChange={value => setSource(value as 'draft' | 'live')}
            />
          </ToolbarSlot>
        ) : (
          <Text as="span" size="2" weight="strong">
            v{liveNumber}
          </Text>
        )}
        <Text as="span" size="2" color="gray700">
          on the
        </Text>
        <ToolbarSlot $width={170}>
          <Select
            label="Requests"
            hideLabel
            size="2"
            value={String(limit)}
            items={limits.map(value => ({
              id: String(value),
              label: `Last ${value} requests`
            }))}
            onChange={value => setLimit(Number(value))}
          />
        </ToolbarSlot>
        <ToolbarEnd>
          <Button
            size="2"
            iconLeft={<RiHistoryLine />}
            onClick={run}
            loading={replay.isLoading}
            disabled={!canReplay}
          >
            {stored ? 'Run Again' : 'Run Replay'}
          </Button>
        </ToolbarEnd>
      </Toolbar>

      <Spacer height={16} />

      {isStale && !replay.isLoading && (
        <>
          <Callout
            color="gray"
            action={
              <Button size="2" variant="outline" onClick={run} disabled={!canReplay}>
                Run Again
              </Button>
            }
          >
            {staleMessage}
          </Callout>
          <Spacer height={16} />
        </>
      )}

      {body}

      {showSaveBar && (
        <>
          <Spacer height={16} />
          <SaveBar>
            <Text size="2" color={summary?.failed ? 'red900' : 'gray700'}>
              {saveMessage}
            </Text>
            <SaveBarActions>
              <Button
                size="2"
                variant="ghost"
                onClick={() => navigate(links.virtualModelHref(virtualModel.id, 'definition'))}
              >
                Edit Draft
              </Button>
              <Button size="2" onClick={save}>
                Save as v{liveNumber + 1}
              </Button>
            </SaveBarActions>
          </SaveBar>
        </>
      )}

      <RequestPanel inferenceLogId={requestId} onClose={() => setRequestId(null)} />
    </>
  );
};
