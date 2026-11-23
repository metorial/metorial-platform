import { codeAt, isDigit, isHex, isWordChar } from '../lib/chars';
import type { Detector } from '../lib/types';

let colon = 58;
let dot = 46;

let octet = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
let ipv4Pattern = new RegExp(`(?<![\\w.])${octet}(?:\\.${octet}){3}(?!\\.?\\w)`, 'y');

// Anchored on dots preceded by a digit: the address starts at most three characters before.
let detectIpv4 = (text: string, out: { type: string; start: number; end: number }[]) => {
  let from = 0;

  while (true) {
    let dotIndex = text.indexOf('.', from);
    if (dotIndex < 0) return;
    from = dotIndex + 1;

    if (!isDigit(codeAt(text, dotIndex - 1))) continue;

    let start = dotIndex - 1;
    while (start > dotIndex - 3 && isDigit(codeAt(text, start - 1))) start--;

    ipv4Pattern.lastIndex = start;
    let match = ipv4Pattern.exec(text);
    if (!match) continue;

    let end = start + match[0].length;
    out.push({ type: 'ip_address', start, end });
    from = end;
  }
};

let isIpv6 = (candidate: string) => {
  let halves = candidate.split('::');
  if (halves.length > 2) return false;

  let groups = halves.flatMap(half => (half ? half.split(':') : []));
  if (groups.some(group => !group.length || group.length > 4)) return false;

  return halves.length == 2 ? groups.length >= 2 && groups.length <= 7 : groups.length == 8;
};

// Runs of hex digits and colons are read once each; timestamps like `12:30:45` fail validation
// because uncompressed addresses need all eight groups.
let detectIpv6 = (text: string, out: { type: string; start: number; end: number }[]) => {
  let from = 0;

  while (true) {
    let first = text.indexOf(':', from);
    if (first < 0) return;

    let start = first;
    while (start > from && isHex(text.charCodeAt(start - 1))) start--;

    let end = first;
    let colons = 0;
    while (end < text.length) {
      let code = text.charCodeAt(end);
      if (code == colon) colons++;
      else if (!isHex(code)) break;
      end++;
    }
    from = end + 1;

    while (
      end > start &&
      text.charCodeAt(end - 1) == colon &&
      codeAt(text, end - 2) != colon
    ) {
      end--;
    }

    let before = codeAt(text, start - 1);
    let after = codeAt(text, end);
    if (colons < 2 || isWordChar(before) || before == dot || isWordChar(after)) continue;

    if (isIpv6(text.slice(start, end))) out.push({ type: 'ip_address', start, end });
  }
};

export let detectIps: Detector = (text, out) => {
  detectIpv4(text, out);
  detectIpv6(text, out);
};
