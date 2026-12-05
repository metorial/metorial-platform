import { useAiGatewayInferenceLog } from '@metorial/state';
import { useEffect, useState } from 'react';

// Logs are written asynchronously after the stream ends; about five seconds of retries covers it.
let retryDelaysMs = [400, 700, 1000, 1400, 1800];

export let useReplyLog = (
  instanceId: string | null | undefined,
  requestId: string | null | undefined
) => {
  let log = useAiGatewayInferenceLog(instanceId, requestId);
  let [attempt, setAttempt] = useState(0);

  let notFound = log.error?.data?.status == 404;
  let gaveUp = notFound && attempt >= retryDelaysMs.length;

  useEffect(() => {
    if (!notFound || attempt >= retryDelaysMs.length) return;

    let timer = setTimeout(() => {
      setAttempt(value => value + 1);
      log.refetch();
    }, retryDelaysMs[attempt]);

    return () => clearTimeout(timer);
  }, [notFound, attempt]);

  return {
    log: log.data,
    isPending: !!requestId && !log.data && !gaveUp && (log.isLoading || notFound),
    gaveUp,
    error: notFound ? null : log.error
  };
};
