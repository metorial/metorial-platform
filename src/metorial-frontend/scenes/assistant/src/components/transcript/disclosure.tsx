import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

type DisclosureContextValue = {
  overrides: Map<string, boolean>;
  setOverride: (id: string, open: boolean) => void;
};

let DisclosureContext = createContext<DisclosureContextValue | null>(null);

export let DisclosureProvider = (p: { children: React.ReactNode; resetKey?: string }) => {
  let [state, setState] = useState(() => ({
    key: p.resetKey,
    overrides: new Map<string, boolean>()
  }));

  let overrides = state.key == p.resetKey ? state.overrides : new Map<string, boolean>();
  if (state.key != p.resetKey) setState({ key: p.resetKey, overrides });

  let setOverride = useCallback(
    (id: string, open: boolean) =>
      setState(current => {
        let next = new Map(current.overrides);
        next.set(id, open);
        return { ...current, overrides: next };
      }),
    []
  );

  let value = useMemo(() => ({ overrides, setOverride }), [overrides, setOverride]);

  return <DisclosureContext.Provider value={value}>{p.children}</DisclosureContext.Provider>;
};

export let useDisclosure = (id: string, defaultOpen: boolean) => {
  let context = useContext(DisclosureContext);
  let [localOpen, setLocalOpen] = useState<boolean | null>(null);

  let override = context ? context.overrides.get(id) : (localOpen ?? undefined);
  let open = override ?? defaultOpen;

  let toggle = useCallback(() => {
    if (context) context.setOverride(id, !open);
    else setLocalOpen(!open);
  }, [context, id, open]);

  return [open, toggle] as const;
};
