import type { DashboardInstanceAiGatewayVirtualModelsValidateOutput } from '@metorial/dashboard-sdk';
import { useValidateAiGatewayVirtualModel } from '@metorial/state';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type DefinitionInput,
  type DefinitionIssue,
  getDefinitionIssues,
  toApiDefinition
} from './definition';

export type DefinitionWarning =
  DashboardInstanceAiGatewayVirtualModelsValidateOutput['warnings'][number];

let serverDebounceMs = 600;

export let mergeIssues = (client: DefinitionIssue[], server: DefinitionIssue[]) => {
  let seen = new Set(client.map(issue => issue.path));
  return [...client, ...server.filter(issue => !seen.has(issue.path))];
};

export let useDefinitionValidation = (opts: {
  instanceId: string | null | undefined;
  definition: DefinitionInput;
  slug: string;
  enabled: boolean;
}) => {
  let client = useMemo(() => getDefinitionIssues(opts.definition), [opts.definition]);
  let validate = useValidateAiGatewayVirtualModel();

  let key = useMemo(() => JSON.stringify(opts.definition), [opts.definition]);
  let latestKey = useRef(key);
  latestKey.current = key;

  let [server, setServer] = useState<{
    key: string;
    errors: DefinitionIssue[];
    warnings: DefinitionWarning[];
  } | null>(null);

  let shouldCheck = opts.enabled && !!opts.instanceId && client.length == 0;

  useEffect(() => {
    if (!shouldCheck || !opts.instanceId) return;

    let requestKey = key;
    let timer = window.setTimeout(async () => {
      let [result] = await validate.mutate({
        instanceId: opts.instanceId!,
        definition: toApiDefinition(opts.definition),
        slug: opts.slug
      });

      if (!result || latestKey.current != requestKey) return;
      setServer({ key: requestKey, errors: result.errors, warnings: result.warnings });
    }, serverDebounceMs);

    return () => window.clearTimeout(timer);
  }, [key, shouldCheck, opts.instanceId, opts.slug]);

  let current = server?.key == key ? server : null;

  return {
    issues: mergeIssues(client, current?.errors ?? []),
    warnings: current?.warnings ?? [],
    isChecking: shouldCheck && !current,
    isServerChecked: !!current
  };
};
