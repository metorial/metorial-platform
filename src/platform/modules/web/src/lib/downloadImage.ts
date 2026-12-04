import { createFetchBudget, guardedFetch } from './fetch';
import { probeImageBytes, sniffImageFormat, type ImageProbeResult } from './imageProbe';
import { DISCOVERY_DEADLINE_MS, MAX_IMAGE_BYTES } from './limits';
import { normalizeStaticSvg } from './staticSvg';

let contentTypes: Record<string, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  ico: 'image/x-icon',
  webp: 'image/webp',
  svg: 'image/svg+xml'
};

export type DownloadedWebImage = Omit<ImageProbeResult, 'bytes'> & {
  bytes: Uint8Array;
  contentType: string;
  finalUrl: string;
};

export let downloadWebImage = async (url: string): Promise<DownloadedWebImage> => {
  let response = await guardedFetch(url, {
    budget: createFetchBudget(DISCOVERY_DEADLINE_MS),
    accept: 'image/*,*/*;q=0.5',
    maxBytes: MAX_IMAGE_BYTES
  });

  let bytes =
    sniffImageFormat(response.bytes) == 'svg'
      ? normalizeStaticSvg(response.bytes)
      : response.bytes;
  let probe = probeImageBytes(bytes);

  return {
    format: probe.format,
    width: probe.width,
    height: probe.height,
    bytes,
    contentType: contentTypes[probe.format]!,
    finalUrl: response.finalUrl
  };
};
