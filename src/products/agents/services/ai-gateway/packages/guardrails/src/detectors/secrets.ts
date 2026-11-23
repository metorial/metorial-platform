import type { Detector } from '../lib/types';

// Every pattern starts with a literal prefix, has bounded repetition and is only tried at the start
// of a token (the shared lookbehind), so a run of token characters is never re-scanned from inside.
let secretPatterns: { type: string; pattern: string }[] = [
  { type: 'aws_access_key', pattern: '(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}' },
  { type: 'github_token', pattern: 'gh[pousr]_[A-Za-z0-9]{36,255}' },
  { type: 'github_token', pattern: 'github_pat_[A-Za-z0-9]{22}_[A-Za-z0-9]{59}' },
  { type: 'anthropic_key', pattern: 'sk-ant-[A-Za-z0-9_-]{32,300}' },
  { type: 'openai_key', pattern: 'sk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,300}' },
  { type: 'openai_key', pattern: 'sk-[A-Za-z0-9]{32,100}' },
  { type: 'stripe_key', pattern: '(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,247}' },
  { type: 'slack_token', pattern: 'xox[abposr]-[A-Za-z0-9-]{10,250}' },
  {
    type: 'slack_webhook',
    pattern:
      'https://hooks\\.slack\\.com/services/T[A-Z0-9]{6,20}/B[A-Z0-9]{6,20}/[A-Za-z0-9]{16,40}'
  },
  { type: 'google_api_key', pattern: 'AIza[A-Za-z0-9_-]{35}' },
  { type: 'google_oauth_secret', pattern: 'GOCSPX-[A-Za-z0-9_-]{28}' },
  { type: 'metorial_key', pattern: 'metorial_(?!pk_)[a-z]{2,8}_[A-Za-z0-9_]{16,200}' },
  {
    type: 'jwt',
    pattern: 'eyJ[A-Za-z0-9_-]{8,4000}\\.eyJ[A-Za-z0-9_-]{8,8000}\\.[A-Za-z0-9_-]{8,1000}'
  }
];

let tokenChar = 'A-Za-z0-9_\\-';
let secretPattern = new RegExp(
  `(?<![${tokenChar}])(?:${secretPatterns.map((entry, i) => `(?<s${i}>${entry.pattern})`).join('|')})(?![${tokenChar}])`,
  'g'
);

let pemBegin = '-----BEGIN ';
let pemHeader = /-----BEGIN (?:[A-Z0-9]{1,20} ){0,3}PRIVATE KEY-----/y;
let pemFooter = /-----END (?:[A-Z0-9]{1,20} ){0,3}PRIVATE KEY-----/g;

let detectPrivateKeys: Detector = (text, out) => {
  let from = 0;
  let footer: { start: number; end: number } | null = null;
  let footerSearchedFrom = -1;

  while (true) {
    let start = text.indexOf(pemBegin, from);
    if (start < 0) return;

    pemHeader.lastIndex = start;
    let header = pemHeader.exec(text);
    if (!header) {
      from = start + pemBegin.length;
      continue;
    }

    let headerEnd = start + header[0].length;

    // The footer search only moves forward, so a key without a footer costs one scan in total.
    if (footerSearchedFrom < 0 || (footer && footer.start < headerEnd)) {
      pemFooter.lastIndex = headerEnd;
      let match = pemFooter.exec(text);
      footer = match ? { start: match.index, end: match.index + match[0].length } : null;
      footerSearchedFrom = headerEnd;
    }

    let end = footer ? footer.end : headerEnd;
    out.push({ type: 'private_key', start, end });
    from = end;
  }
};

export let detectSecrets: Detector = (text, out) => {
  for (let match of text.matchAll(secretPattern)) {
    let groups = match.groups!;
    let index = secretPatterns.findIndex((_, i) => groups[`s${i}`] !== undefined);

    out.push({
      type: secretPatterns[index]!.type,
      start: match.index,
      end: match.index + match[0].length
    });
  }

  detectPrivateKeys(text, out);
};
