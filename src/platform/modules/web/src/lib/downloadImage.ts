import { createFetchBudget, guardedFetch } from './fetch';
import { ImageRejectedError, probeImageBytes, type ImageProbeResult } from './imageProbe';
import { DISCOVERY_DEADLINE_MS, MAX_IMAGE_BYTES } from './limits';

export type DownloadedWebImage = Omit<ImageProbeResult, 'bytes'> & {
  bytes: Uint8Array;
  contentType: string;
  finalUrl: string;
};

let contentTypes: Record<string, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  ico: 'image/x-icon',
  webp: 'image/webp',
  svg: 'image/svg+xml'
};

let unsafeSvgPattern =
  /<script|<foreignObject|<iframe|<embed|<object|\son[a-z]+\s*=|javascript:|<!ENTITY/i;

export let downloadWebImage = async (url: string): Promise<DownloadedWebImage> => {
  let response = await guardedFetch(url, {
    budget: createFetchBudget(DISCOVERY_DEADLINE_MS),
    accept: 'image/*,*/*;q=0.5',
    maxBytes: MAX_IMAGE_BYTES
  });

  let probe = probeImageBytes(response.bytes);
  if (
    probe.format == 'svg' &&
    unsafeSvgPattern.test(new TextDecoder().decode(response.bytes))
  ) {
    throw new ImageRejectedError('not_an_image');
  }

  return {
    format: probe.format,
    width: probe.width,
    height: probe.height,
    bytes: response.bytes,
    contentType: contentTypes[probe.format]!,
    finalUrl: response.finalUrl
  };
};
