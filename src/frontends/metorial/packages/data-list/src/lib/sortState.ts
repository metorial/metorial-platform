import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { DataListConfig } from '../config';

let sortParam = 'sort';

export let useSortState = (sort: DataListConfig['sort'], syncUrl: boolean) => {
  let [searchParams, setSearchParams] = useSearchParams();
  let [localValue, setLocalValue] = useState(sort?.default);

  let isKnown = (value: string | null | undefined): value is string =>
    !!value && !!sort?.options.some(option => option.id == value);

  let urlValue = searchParams.get(sortParam);
  let value = sort
    ? syncUrl
      ? isKnown(urlValue)
        ? urlValue
        : sort.default
      : isKnown(localValue)
        ? localValue
        : sort.default
    : undefined;

  let setValue = useCallback(
    (next: string) => {
      if (!sort) return;
      if (!syncUrl) return setLocalValue(next);

      setSearchParams(
        current => {
          let params = new URLSearchParams(current);
          if (next == sort.default) params.delete(sortParam);
          else params.set(sortParam, next);
          params.delete('before');
          params.delete('after');
          return params;
        },
        { replace: true }
      );
    },
    [sort, syncUrl, setSearchParams]
  );

  return [value, setValue] as const;
};
