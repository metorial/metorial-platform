import { safeFetch } from '@lowerdeck/ssrf';

let proxyBaseUrl: string | null = null;

// Sends every destination request to `<baseUrl>/<original host>/<original path>` instead of the
// real intake, so one stand-in can answer for every provider. Used by the e2e stack only; it skips
// the SSRF guard because the stand-in runs on a private address.
export let routeDestinationTrafficThrough = (baseUrl: string | null) => {
  proxyBaseUrl = baseUrl?.replace(/\/+$/, '') ?? null;
};

export let destinationFetch = async (url: string, init: RequestInit) => {
  if (!proxyBaseUrl) return await safeFetch(url, init as any);

  let parsed = new URL(url);
  return await fetch(`${proxyBaseUrl}/${parsed.host}${parsed.pathname}${parsed.search}`, init);
};
