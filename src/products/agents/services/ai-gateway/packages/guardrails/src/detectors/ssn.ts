import type { Detector } from '../lib/types';

// Dashed form only: bare nine-digit runs are mostly ids. Area 000, 666 and 9xx, group 00 and
// serial 0000 are never issued.
let ssnPattern = /(?<![\w-])(?!000|666|9)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\w-])/g;

export let detectSsns: Detector = (text, out) => {
  if (text.indexOf('-') < 0) return;

  for (let match of text.matchAll(ssnPattern)) {
    out.push({ type: 'ssn', start: match.index, end: match.index + match[0].length });
  }
};
