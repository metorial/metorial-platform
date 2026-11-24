import type { SlackBlock } from './blocks';

let isSlackResponseUrl = (raw: string) => {
  try {
    let url = new URL(raw);
    return url.protocol == 'https:' && url.hostname == 'hooks.slack.com';
  } catch {
    return false;
  }
};

export let respondToSlack = async (
  responseUrl: string | null | undefined,
  body: {
    text: string;
    blocks?: SlackBlock[];
    replaceOriginal?: boolean;
    deleteOriginal?: boolean;
  }
) => {
  if (!responseUrl || !isSlackResponseUrl(responseUrl)) return false;

  let response = await fetch(responseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: body.text,
      ...(body.blocks ? { blocks: body.blocks } : {}),
      ...(body.deleteOriginal
        ? { delete_original: true }
        : body.replaceOriginal
          ? { replace_original: true }
          : { replace_original: false, response_type: 'ephemeral' })
    }),
    signal: AbortSignal.timeout(10_000)
  }).catch(() => null);

  return !!response?.ok;
};
