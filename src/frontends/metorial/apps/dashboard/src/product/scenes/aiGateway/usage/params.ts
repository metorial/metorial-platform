import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

export let useSearchParamOption = <Id extends string>(
  name: string,
  ids: readonly Id[],
  defaultId: Id
) => {
  let [params, setParams] = useSearchParams();
  let value = params.get(name);
  let current = ids.find(id => id == value) ?? defaultId;

  let setCurrent = useCallback(
    (next: Id) =>
      setParams(
        existing => {
          let updated = new URLSearchParams(existing);
          if (next == defaultId) updated.delete(name);
          else updated.set(name, next);
          return updated;
        },
        { replace: true }
      ),
    [name, defaultId, setParams]
  );

  return [current, setCurrent] as const;
};
