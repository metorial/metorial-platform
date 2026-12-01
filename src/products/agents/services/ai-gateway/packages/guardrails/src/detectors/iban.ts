import { codeAt, isDigit, isUpper, isWordChar } from '../lib/chars';
import type { Detector } from '../lib/types';

let space = 32;

let ibanLengths: Record<string, number> = {
  AD: 24,
  AE: 23,
  AL: 28,
  AT: 20,
  AZ: 28,
  BA: 20,
  BE: 16,
  BG: 22,
  BH: 22,
  BI: 27,
  BR: 29,
  BY: 28,
  CH: 21,
  CR: 22,
  CY: 28,
  CZ: 24,
  DE: 22,
  DJ: 27,
  DK: 18,
  DO: 28,
  EE: 20,
  EG: 29,
  ES: 24,
  FI: 18,
  FK: 18,
  FO: 18,
  FR: 27,
  GB: 22,
  GE: 22,
  GI: 23,
  GL: 18,
  GR: 27,
  GT: 28,
  HR: 21,
  HU: 28,
  IE: 22,
  IL: 23,
  IQ: 23,
  IS: 26,
  IT: 27,
  JO: 30,
  KW: 30,
  KZ: 20,
  LB: 28,
  LC: 32,
  LI: 21,
  LT: 20,
  LU: 20,
  LV: 21,
  LY: 25,
  MC: 27,
  MD: 24,
  ME: 22,
  MK: 19,
  MN: 20,
  MR: 27,
  MT: 31,
  MU: 30,
  NI: 28,
  NL: 18,
  NO: 15,
  OM: 23,
  PK: 24,
  PL: 28,
  PS: 29,
  PT: 25,
  QA: 29,
  RO: 24,
  RS: 22,
  RU: 33,
  SA: 24,
  SC: 31,
  SD: 18,
  SE: 24,
  SI: 19,
  SK: 24,
  SM: 27,
  SO: 23,
  ST: 25,
  SV: 28,
  TL: 23,
  TN: 24,
  TR: 26,
  UA: 29,
  VA: 22,
  VG: 24,
  XK: 20,
  YE: 30
};

let isIbanChar = (code: number) => isDigit(code) || isUpper(code);

let checksumValid = (iban: string) => {
  let rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;

  for (let i = 0; i < rearranged.length; i++) {
    let code = rearranged.charCodeAt(i);
    let value = isDigit(code) ? code - 48 : code - 55;
    remainder = (value > 9 ? remainder * 100 + value : remainder * 10 + value) % 97;
  }

  return remainder == 1;
};

// Reads exactly the country's IBAN length, so trailing words never end up inside a match, and
// allows the single spaces of the printed form (`DE89 3704 0044 0532 0130 00`).
let readIban = (text: string, start: number, length: number) => {
  let compact = '';
  let i = start;

  while (compact.length < length && i < text.length) {
    let code = text.charCodeAt(i);

    if (isIbanChar(code)) {
      compact += text[i];
      i++;
      continue;
    }

    if (code == space && compact.length >= 4 && isIbanChar(codeAt(text, i + 1))) {
      i++;
      continue;
    }

    return null;
  }

  if (compact.length < length || isWordChar(codeAt(text, i))) return null;

  return { end: i, compact };
};

export let detectIbans: Detector = (text, out) => {
  let candidates = /[A-Z]{2}\d{2}/g;
  let candidate: RegExpExecArray | null;

  while ((candidate = candidates.exec(text))) {
    let start = candidate.index;
    let length = ibanLengths[candidate[0].slice(0, 2)];
    candidates.lastIndex = start + 1;

    if (!length || isWordChar(codeAt(text, start - 1))) continue;

    let iban = readIban(text, start, length);
    if (iban && checksumValid(iban.compact)) {
      out.push({ type: 'iban', start, end: iban.end });
      candidates.lastIndex = iban.end;
    }
  }
};
