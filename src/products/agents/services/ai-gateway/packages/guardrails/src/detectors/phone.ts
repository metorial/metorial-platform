import { codeAt, isDigit, isWordChar } from '../lib/chars';
import type { Detector } from '../lib/types';

let maxRunLength = 24;

let plus = 43;
let openParen = 40;
let closeParen = 41;
let space = 32;
let hyphen = 45;
let dot = 46;
let slash = 47;

let isSeparator = (code: number) => code == space || code == hyphen || code == dot;

// Characters that make a digit run part of something larger (an identifier, a date, a version).
let joinsBefore = (code: number) =>
  isWordChar(code) || code == plus || code == hyphen || code == dot || code == slash;

type Run = {
  end: number;
  groupStarts: number[];
  groupLengths: number[];
  plus: boolean;
  parenGroup: number | null;
};

let readRun = (text: string, start: number): Run | null => {
  let groupStarts: number[] = [];
  let groupLengths: number[] = [];
  let groupStart = -1;
  let plusSign = false;
  let parenGroup: number | null = null;
  let inParen = false;
  let lastWasSeparator = false;
  let i = start;

  let closeGroup = () => {
    groupStarts.push(groupStart);
    groupLengths.push(i - groupStart);
    groupStart = -1;
  };

  if (text.charCodeAt(i) == plus) {
    plusSign = true;
    i++;
  }

  let limit = Math.min(text.length, start + maxRunLength);

  for (; i < limit; i++) {
    let code = text.charCodeAt(i);

    if (isDigit(code)) {
      if (groupStart < 0) groupStart = i;
      lastWasSeparator = false;
      continue;
    }

    if (code == openParen && !inParen && groupStart < 0 && parenGroup === null) {
      inParen = true;
      parenGroup = groupStarts.length;
      continue;
    }

    if (code == closeParen && inParen && groupStart >= 0) {
      inParen = false;
      closeGroup();
      lastWasSeparator = true;
      continue;
    }

    if (isSeparator(code) && !inParen) {
      if (groupStart >= 0) {
        closeGroup();
        lastWasSeparator = true;
        continue;
      }
      if (lastWasSeparator && code == space && codeAt(text, i - 1) == closeParen) continue;
    }

    break;
  }

  if (inParen) return null;
  if (groupStart >= 0) closeGroup();
  if (!groupStarts.length) return null;

  let end = i;
  while (
    end > start &&
    !isDigit(text.charCodeAt(end - 1)) &&
    text.charCodeAt(end - 1) != closeParen
  ) {
    end--;
  }

  let next = codeAt(text, end);
  if (isWordChar(next)) return null;
  if ((next == hyphen || next == dot) && isDigit(codeAt(text, end + 1))) return null;

  return { end, groupStarts, groupLengths, plus: plusSign, parenGroup };
};

let isInternational = (text: string, run: Run) => {
  let digits = run.groupLengths.reduce((total, length) => total + length, 0);
  return digits >= 8 && digits <= 15 && text[run.groupStarts[0]!] != '0';
};

// North American numbers need separators (`415-555-2671`, `(415) 555 2671`), so bare digit runs
// such as timestamps and ids are never taken for phone numbers.
let isNorthAmerican = (text: string, run: Run) => {
  let offset =
    run.groupLengths.length == 4 &&
    run.groupLengths[0] == 1 &&
    text[run.groupStarts[0]!] == '1'
      ? 1
      : 0;
  let lengths = run.groupLengths.slice(offset);
  let starts = run.groupStarts.slice(offset);

  if (lengths.length != 3 || lengths[0] != 3 || lengths[1] != 3 || lengths[2] != 4)
    return false;
  if (text[starts[0]!]! < '2' || text[starts[1]!]! < '2') return false;

  return run.parenGroup === null || run.parenGroup == offset;
};

// Where a run can start: a North American number has a separator after its first one or three
// digits, the other forms continue with a digit.
let candidatePattern = /(?<![\w+./-])(?:[+(]\d|\d{3}[ .-]|1[ .-])/g;

export let detectPhones: Detector = (text, out) => {
  let candidates = new RegExp(candidatePattern);
  let candidate: RegExpExecArray | null;

  while ((candidate = candidates.exec(text))) {
    let start = candidate.index;
    candidates.lastIndex = start + 1;
    if (joinsBefore(codeAt(text, start - 1))) continue;

    let run = readRun(text, start);
    if (run && (run.plus ? isInternational(text, run) : isNorthAmerican(text, run))) {
      out.push({ type: 'phone', start, end: run.end });
      candidates.lastIndex = run.end;
    }
  }
};
