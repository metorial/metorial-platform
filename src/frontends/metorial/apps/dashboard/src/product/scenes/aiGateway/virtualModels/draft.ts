import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  type DefinitionInput,
  type DraftDefinition,
  definitionsEqual,
  remapPositionsToLive,
  toDefinitionInput,
  toDraft,
  type VirtualModel
} from './definition';
import type { GraphPositions } from './graph';

export type VirtualModelDraftEntry = {
  baseVersionId: string | null;
  baseVersionNumber: number | null;
  definition: DraftDefinition | null;
  positions: GraphPositions;
};

let storagePrefix = 'aig-vm-draft';

export let draftStorageKey = (instanceId: string, virtualModelId: string) =>
  `${storagePrefix}:${instanceId}:${virtualModelId}`;

let entries = new Map<string, VirtualModelDraftEntry | null>();
let listeners = new Map<string, Set<() => void>>();

let readStorage = (key: string): VirtualModelDraftEntry | null => {
  try {
    let raw = window.localStorage.getItem(key);
    if (!raw) return null;

    let parsed = JSON.parse(raw) as VirtualModelDraftEntry;
    if (typeof parsed != 'object' || !parsed) return null;

    return { ...parsed, positions: parsed.positions ?? {} };
  } catch {
    return null;
  }
};

let readEntry = (key: string) => {
  if (!entries.has(key)) entries.set(key, readStorage(key));
  return entries.get(key) ?? null;
};

let notify = (key: string) => listeners.get(key)?.forEach(listener => listener());

let writeEntry = (key: string, entry: VirtualModelDraftEntry | null) => {
  let isEmpty = !entry || (!entry.definition && !Object.keys(entry.positions).length);
  entries.set(key, isEmpty ? null : entry);

  try {
    if (isEmpty) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(entry));
  } catch {}

  notify(key);
};

let subscribe = (key: string, listener: () => void) => {
  let set = listeners.get(key) ?? new Set();
  set.add(listener);
  listeners.set(key, set);

  let onStorage = (event: StorageEvent) => {
    if (event.key != key) return;
    entries.set(key, readStorage(key));
    notify(key);
  };
  window.addEventListener('storage', onStorage);

  return () => {
    set.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
};

let noopSubscribe = () => () => {};

export type DraftUpdater = (draft: DraftDefinition) => void | DraftDefinition;

export let useVirtualModelDraft = (
  instanceId: string | null | undefined,
  virtualModel: VirtualModel | null | undefined,
  saving = false
) => {
  let key = instanceId && virtualModel ? draftStorageKey(instanceId, virtualModel.id) : null;
  let liveVersion = virtualModel?.currentVersion ?? null;

  let subscribeToKey = useCallback(
    (listener: () => void) => (key ? subscribe(key, listener) : noopSubscribe()),
    [key]
  );
  let entry = useSyncExternalStore(subscribeToKey, () => (key ? readEntry(key) : null));

  let live = useMemo(() => toDraft(liveVersion?.definition), [liveVersion]);
  let liveInput = useMemo(() => toDefinitionInput(live), [live]);

  let draftInput = useMemo(
    () => (entry?.definition ? toDefinitionInput(entry.definition) : null),
    [entry?.definition]
  );
  let isDirty = !!draftInput && !definitionsEqual(draftInput, liveInput);
  let isStale = isDirty && entry?.baseVersionId != (liveVersion?.id ?? null);

  let definition =
    entry?.definition && (isDirty || entry.baseVersionId == liveVersion?.id)
      ? entry.definition
      : live;
  let definitionInput = isDirty && draftInput ? draftInput : liveInput;

  let baseVersion = isDirty
    ? entry?.baseVersionId
      ? { id: entry.baseVersionId, number: entry.baseVersionNumber ?? 0 }
      : null
    : liveVersion
      ? { id: liveVersion.id, number: liveVersion.number }
      : null;

  let positions = entry?.positions ?? {};

  let write = useCallback(
    (next: Partial<VirtualModelDraftEntry>) => {
      if (!key) return;

      let current = readEntry(key);
      writeEntry(key, {
        baseVersionId: current?.baseVersionId ?? liveVersion?.id ?? null,
        baseVersionNumber: current?.baseVersionNumber ?? liveVersion?.number ?? null,
        definition: current?.definition ?? null,
        positions: current?.positions ?? {},
        ...next
      });
    },
    [key, liveVersion?.id, liveVersion?.number]
  );

  let setDefinition = useCallback(
    (next: DraftDefinition) => {
      if (!key) return;

      let current = readEntry(key);
      let currentIsDirty =
        !!current?.definition &&
        !definitionsEqual(toDefinitionInput(current.definition), liveInput);
      let matchesLive = definitionsEqual(toDefinitionInput(next), liveInput);

      write({
        definition: matchesLive && !saving ? null : next,
        ...(currentIsDirty
          ? {}
          : {
              baseVersionId: liveVersion?.id ?? null,
              baseVersionNumber: liveVersion?.number ?? null
            })
      });
    },
    [key, write, liveInput, liveVersion?.id, liveVersion?.number, saving]
  );

  let latest = useCallback(
    () => (key ? readEntry(key)?.definition : null) ?? live,
    [key, live]
  );

  let update = useCallback(
    (updater: DraftUpdater) => {
      let next = structuredClone(latest());
      let result = updater(next);
      setDefinition(result ?? next);
    },
    [latest, setDefinition]
  );

  let replace = useCallback(
    (next: DraftDefinition | DefinitionInput) => {
      let rules = next.rules as { _key?: string }[];
      let isDraft = rules.every(rule => typeof rule._key == 'string');
      setDefinition(isDraft ? (next as DraftDefinition) : toDraft(next, latest()));
    },
    [latest, setDefinition]
  );

  let discard = useCallback(() => {
    if (key) writeEntry(key, null);
  }, [key]);

  let keepEditing = useCallback(
    () =>
      write({
        baseVersionId: liveVersion?.id ?? null,
        baseVersionNumber: liveVersion?.number ?? null
      }),
    [write, liveVersion?.id, liveVersion?.number]
  );

  let afterSave = useCallback(
    (saved: DefinitionInput, version: { id: string; number: number } | null) => {
      if (!key) return;

      let current = readEntry(key);
      if (!current) return;

      let definition = current.definition;
      if (definition && !definitionsEqual(toDefinitionInput(definition), saved)) {
        writeEntry(key, {
          ...current,
          baseVersionId: version?.id ?? null,
          baseVersionNumber: version?.number ?? null
        });
        return;
      }

      writeEntry(key, {
        baseVersionId: null,
        baseVersionNumber: null,
        definition: null,
        positions: definition
          ? remapPositionsToLive(definition, current.positions)
          : current.positions
      });
    },
    [key]
  );

  let setPositions = useCallback(
    (next: GraphPositions | ((current: GraphPositions) => GraphPositions)) => {
      if (!key) return;

      let current = readEntry(key)?.positions ?? {};
      write({ positions: typeof next == 'function' ? next(current) : next });
    },
    [key, write]
  );

  return {
    definition,
    definitionInput,
    live,
    liveInput,
    baseVersion,
    liveVersion: liveVersion ? { id: liveVersion.id, number: liveVersion.number } : null,
    isDirty,
    isStale,
    update,
    replace,
    discard,
    keepEditing,
    afterSave,
    positions,
    setPositions
  };
};

export type VirtualModelDraft = ReturnType<typeof useVirtualModelDraft>;
