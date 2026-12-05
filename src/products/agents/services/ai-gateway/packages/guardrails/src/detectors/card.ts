import { codeAt, isDigit, isWordChar } from '../lib/chars';
import type { Detector } from '../lib/types';

let minDigits = 13;
let maxDigits = 19;

let space = 32;
let hyphen = 45;

let luhnValid = (digits: string) => {
  let sum = 0;
  let double = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let value = digits.charCodeAt(i) - 48;
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }

  return sum % 10 == 0;
};

// Issuer prefixes of the major networks; random digit runs that happen to pass Luhn rarely match one.
let hasIssuerPrefix = (digits: string) => {
  let two = Number(digits.slice(0, 2));
  let three = Number(digits.slice(0, 3));
  let four = Number(digits.slice(0, 4));

  if (digits[0] == '4') return true;
  if (two >= 51 && two <= 55) return true;
  if (four >= 2221 && four <= 2720) return true;
  if (two == 34 || two == 37) return digits.length == 15;
  if (two == 36 || two == 38 || (three >= 300 && three <= 305)) return true;
  if (four >= 3528 && four <= 3589) return true;
  if (four == 6011 || two == 65 || two == 62 || (three >= 644 && three <= 649)) return true;

  return false;
};

// Every issuer prefix starts with 2 to 6 and every group has at least three digits.
let candidatePattern = /(?<![\w.-])[2-6]\d\d/g;

export let detectCards: Detector = (text, out) => {
  let candidates = new RegExp(candidatePattern);
  let candidate: RegExpExecArray | null;
  let length = text.length;

  while ((candidate = candidates.exec(text))) {
    let i = candidate.index;
    let previous = codeAt(text, i - 1);
    if (isWordChar(previous)) {
      candidates.lastIndex = i + 1;
      continue;
    }

    let digitCount = 0;
    let separator = -1;
    let groupLength = 0;
    let groupsValid = true;
    let grouped = false;
    let j = i;

    while (j < length && digitCount <= maxDigits) {
      let current = text.charCodeAt(j);

      if (isDigit(current)) {
        digitCount++;
        groupLength++;
        j++;
        continue;
      }

      if (current != space && current != hyphen) break;
      if (!isDigit(codeAt(text, j + 1))) break;
      if (separator != -1 && separator != current) break;

      separator = current;
      grouped = true;
      if (groupLength < 3 || groupLength > 6) groupsValid = false;
      groupLength = 0;
      j++;
    }

    if (grouped && (groupLength < 3 || groupLength > 6)) groupsValid = false;

    if (
      groupsValid &&
      digitCount >= minDigits &&
      digitCount <= maxDigits &&
      !isWordChar(codeAt(text, j))
    ) {
      let digits = grouped ? text.slice(i, j).replace(/[ -]/g, '') : text.slice(i, j);
      if (hasIssuerPrefix(digits) && luhnValid(digits)) {
        out.push({ type: 'credit_card', start: i, end: j });
      }
    }

    candidates.lastIndex = j;
  }
};
