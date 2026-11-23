import { codeAt, isAsciiAlnum, isLower, isUpper } from '../lib/chars';
import type { Detector } from '../lib/types';

let maxLocalLength = 64;
let maxDomainLength = 253;

let isLocalChar = (code: number) =>
  isAsciiAlnum(code) || code == 46 || code == 95 || code == 37 || code == 43 || code == 45;

let isDomainChar = (code: number) => isAsciiAlnum(code) || code == 46 || code == 45;

let isValidDomain = (domain: string) => {
  let labels = domain.split('.');
  if (labels.length < 2) return false;

  for (let label of labels) {
    if (!label.length || label.length > 63) return false;
    if (label.startsWith('-') || label.endsWith('-')) return false;
  }

  let tld = labels[labels.length - 1]!;
  if (tld.length < 2) return false;

  for (let i = 0; i < tld.length; i++) {
    let code = tld.charCodeAt(i);
    if (!isUpper(code) && !isLower(code)) return false;
  }

  return true;
};

// Anchored on `@`: the local part is read backwards and the domain forwards from each one. Neither
// side can cross another `@`, so every character is visited at most twice.
export let detectEmails: Detector = (text, out) => {
  let from = 0;
  let previousEnd = 0;

  while (true) {
    let at = text.indexOf('@', from);
    if (at < 0) return;
    from = at + 1;

    let start = at;
    while (start > previousEnd && isLocalChar(codeAt(text, start - 1))) {
      start--;
      if (at - start > maxLocalLength) break;
    }
    if (at - start > maxLocalLength) continue;
    while (start < at && text.charCodeAt(start) == 46) start++;
    if (start == at || text.charCodeAt(at - 1) == 46) continue;

    let end = at + 1;
    while (end < text.length && isDomainChar(text.charCodeAt(end))) {
      end++;
      if (end - at > maxDomainLength + 1) break;
    }
    if (end - at > maxDomainLength + 1) continue;
    while (
      end > at + 1 &&
      (text.charCodeAt(end - 1) == 46 || text.charCodeAt(end - 1) == 45)
    ) {
      end--;
    }

    if (!isValidDomain(text.slice(at + 1, end))) continue;

    out.push({ type: 'email', start, end });
    previousEnd = end;
    from = end;
  }
};
