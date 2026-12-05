import type { DashboardInstanceAiGatewayVirtualModelsReplayOutput } from '@metorial/dashboard-sdk';
import { useCallback, useSyncExternalStore } from 'react';

export type ReplayOutput = DashboardInstanceAiGatewayVirtualModelsReplayOutput;

export type ReplayResult = ReplayOutput['results'][number];

export type ReplayRoute = { ruleId: string | null; model: string | null };

export type ReplayOutcome = 'changed' | 'failed' | 'same';

export type ReplaySignal = NonNullable<
  NonNullable<NonNullable<ReplayResult['replayed']>['decision']>['signals']
>[string];

export type ReplayTraceOutcome = NonNullable<
  ReplayResult['replayed']
>['trace'][number]['outcome'];

export type RouteShift = {
  key: string;
  from: ReplayRoute;
  to: ReplayRoute;
  count: number;
};

export type StoredReplay = {
  output: ReplayOutput;
  definitionJson: string;
  limit: number;
  ranAt: Date;
};

export let traceOutcomeLabels: Record<ReplayTraceOutcome, string> = {
  matched: 'matched',
  not_matched: 'no match',
  error: 'error',
  signals_unavailable: 'no signals'
};

// The API reports failed replays as changed, so failures are split out before counting changes.
export let replayOutcome = (result: ReplayResult): ReplayOutcome => {
  if (result.error || !result.replayed) return 'failed';
  return result.changed ? 'changed' : 'same';
};

export let summarizeReplay = (output: ReplayOutput) => {
  let counts: Record<ReplayOutcome, number> = { changed: 0, failed: 0, same: 0 };
  for (let result of output.results) counts[replayOutcome(result)]++;

  let decisions = output.results.flatMap(result =>
    result.replayed?.decision ? [result.replayed.decision] : []
  );

  return {
    total: output.results.length,
    ...counts,
    usesDecisionModel: decisions.length > 0,
    decisionCalls: decisions.filter(decision => decision.costUsd > 0).length,
    decisionCostUsd: output.summary.decisionCostUsd
  };
};

export type ReplaySummary = ReturnType<typeof summarizeReplay>;

let routeKey = (route: ReplayRoute) => `${route.ruleId ?? ''}\u0000${route.model ?? ''}`;

export let routeShiftKey = (result: ReplayResult) =>
  result.replayed ? `${routeKey(result.original)}\u0001${routeKey(result.replayed)}` : null;

export let groupRouteShifts = (results: ReplayResult[]): RouteShift[] => {
  let shifts = new Map<string, RouteShift>();

  for (let result of results) {
    let key = routeShiftKey(result);
    if (!key || !result.replayed || replayOutcome(result) != 'changed') continue;

    let shift = shifts.get(key);
    if (shift) shift.count++;
    else {
      shifts.set(key, {
        key,
        from: { ruleId: result.original.ruleId, model: result.original.model },
        to: { ruleId: result.replayed.ruleId, model: result.replayed.model },
        count: 1
      });
    }
  }

  return [...shifts.values()].sort((a, b) => b.count - a.count);
};

let percent = (ratio: number) => `${Math.round(ratio * 100)}%`;

export let formatSignal = (name: string, signal: ReplaySignal) => {
  if (signal.type == 'boolean')
    return `${name} = ${signal.value} (${percent(signal.probability)})`;
  if (signal.type == 'choice')
    return `${name} = ${signal.choice} (${percent(signal.confidence)})`;
  return `${name} = ${signal.score} (${percent(signal.confidence)})`;
};

let storedReplays = new Map<string, StoredReplay>();
let listeners = new Map<string, Set<() => void>>();

export let replayStoreKey = (instanceId: string, virtualModelId: string) =>
  `${instanceId}:${virtualModelId}`;

export let storeReplay = (key: string, entry: StoredReplay) => {
  storedReplays.set(key, entry);
  listeners.get(key)?.forEach(listener => listener());
};

export let useStoredReplay = (key: string | null) => {
  let subscribe = useCallback(
    (listener: () => void) => {
      if (!key) return () => {};

      let set = listeners.get(key) ?? new Set();
      set.add(listener);
      listeners.set(key, set);

      return () => {
        set.delete(listener);
      };
    },
    [key]
  );

  return useSyncExternalStore(subscribe, () =>
    key ? (storedReplays.get(key) ?? null) : null
  );
};
