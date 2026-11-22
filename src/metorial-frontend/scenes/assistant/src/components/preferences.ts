import { useCallback, useSyncExternalStore } from 'react';
import type { AgentOrbVariant } from './agentOrb';
import type { Verbosity } from './transcript/grouping';

type Preferences = {
  orbVariant: AgentOrbVariant;
  verbosity: Verbosity;
};

let storageKey = 'metorial.agents.preferences';

let defaults: Preferences = {
  orbVariant: 'nebula',
  verbosity: 'summary'
};

let listeners = new Set<() => void>();

let read = (): Preferences => {
  if (typeof window == 'undefined') return defaults;

  try {
    let parsed = JSON.parse(window.localStorage.getItem(storageKey) ?? '{}');
    return {
      orbVariant: parsed.orbVariant == 'constellation' ? 'constellation' : 'nebula',
      verbosity: parsed.verbosity == 'all' ? 'all' : 'summary'
    };
  } catch {
    return defaults;
  }
};

let current = read();

let subscribe = (listener: () => void) => {
  listeners.add(listener);

  let onStorage = (event: StorageEvent) => {
    if (event.key != storageKey) return;
    current = read();
    listener();
  };
  window.addEventListener('storage', onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
};

let update = (patch: Partial<Preferences>) => {
  current = { ...current, ...patch };
  window.localStorage.setItem(storageKey, JSON.stringify(current));
  listeners.forEach(listener => listener());
};

export let useAgentPreferences = () => {
  let preferences = useSyncExternalStore(
    subscribe,
    () => current,
    () => defaults
  );

  let setOrbVariant = useCallback((orbVariant: AgentOrbVariant) => update({ orbVariant }), []);
  let setVerbosity = useCallback((verbosity: Verbosity) => update({ verbosity }), []);

  return { ...preferences, setOrbVariant, setVerbosity };
};
