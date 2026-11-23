import { isWordChar } from './lib/chars';

export type TermMatch = { start: number; end: number; term: number };

export type TermMatcher = {
  terms: string[];
  stateCount: number;
  find: (text: string) => TermMatch[];
};

// `exact` matches terms as given: no case folding, no whitespace normalization.
export type TermMatcherOptions = { exact?: boolean; wholeWord?: boolean };

let space = 32;
let lowerCache = new Map<number, number>();

let isWhitespace = (code: number) =>
  code == space ||
  (code >= 9 && code <= 13) ||
  code == 0xa0 ||
  code == 0x1680 ||
  (code >= 0x2000 && code <= 0x200a) ||
  code == 0x2028 ||
  code == 0x2029 ||
  code == 0x202f ||
  code == 0x205f ||
  code == 0x3000 ||
  code == 0xfeff;

let toLower = (code: number) => {
  let cached = lowerCache.get(code);
  if (cached !== undefined) return cached;

  let lower = String.fromCharCode(code).toLowerCase();
  let result = lower.length == 1 ? lower.charCodeAt(0) : code;
  lowerCache.set(code, result);

  return result;
};

let wordBit = 1 << 16;

let foldCode = (code: number) =>
  isWhitespace(code)
    ? space
    : code >= 65 && code <= 90
      ? code + 32
      : code < 128
        ? code
        : toLower(code);

let exactCode = (code: number) => code;

// Per character: the code the automaton reads in the low 16 bits, whether it is part of a word in
// bit 16. ASCII comes from a table, everything else is computed.
let infoOf = (code: number, normalize: (code: number) => number) =>
  normalize(code) | (isWordChar(code) ? wordBit : 0);

let asciiInfo = (normalize: (code: number) => number) =>
  Int32Array.from({ length: 128 }, (_, code) => infoOf(code, normalize));

let foldedAscii = asciiInfo(foldCode);
let exactAscii = asciiInfo(exactCode);

let isWord = (code: number) =>
  code < 128 ? (exactAscii[code]! & wordBit) != 0 : isWordChar(code);

export let normalizeTerm = (term: string) => term.trim().replace(/\s+/g, ' ');

// Aho-Corasick: one pass over the text finds every term, in time linear in the text plus the
// matches, whatever the terms are. Each position reports only its longest acceptable term.
export let createTermMatcher = (
  terms: string[],
  options: TermMatcherOptions = {}
): TermMatcher => {
  let exact = options.exact ?? false;
  let normalize = exact ? exactCode : foldCode;
  let ascii = exact ? exactAscii : foldedAscii;
  let wholeWord = options.wholeWord ?? true;

  let transitions: Map<number, number>[] = [new Map()];
  let depth: number[] = [0];
  let termAt: number[] = [-1];

  let normalizedTerms = exact ? terms : terms.map(normalizeTerm);

  normalizedTerms.forEach((term, index) => {
    if (!term) return;

    let state = 0;
    for (let i = 0; i < term.length; i++) {
      let code = normalize(term.charCodeAt(i));
      let next = transitions[state]!.get(code);

      if (next === undefined) {
        next = transitions.length;
        transitions.push(new Map());
        depth.push(depth[state]! + 1);
        termAt.push(-1);
        transitions[state]!.set(code, next);
      }

      state = next;
    }

    if (termAt[state] == -1) termAt[state] = index;
  });

  let fail = new Int32Array(transitions.length);
  let outputLink = new Int32Array(transitions.length);
  let queue: number[] = [];

  for (let child of transitions[0]!.values()) queue.push(child);

  for (let head = 0; head < queue.length; head++) {
    let state = queue[head]!;

    for (let [code, child] of transitions[state]!) {
      let fallback = fail[state]!;
      while (fallback && !transitions[fallback]!.has(code)) fallback = fail[fallback]!;

      let target = transitions[fallback]!.get(code);
      fail[child] = target !== undefined && target != child ? target : 0;
      outputLink[child] =
        termAt[fail[child]!] != -1 ? fail[child]! : outputLink[fail[child]!]!;

      queue.push(child);
    }
  }

  let root = new Int32Array(128);
  for (let [code, child] of transitions[0]!) if (code < 128) root[code] = child;

  // The edges of state s are edgeCode/edgeTarget[edgeStart[s] .. edgeStart[s + 1]], sorted by
  // code; flat typed arrays are much faster to walk than a Map per state.
  let edgeStart = new Int32Array(transitions.length + 1);
  transitions.forEach(
    (edges, state) => (edgeStart[state + 1] = edgeStart[state]! + edges.size)
  );

  let edgeCode = new Int32Array(edgeStart[transitions.length]!);
  let edgeTarget = new Int32Array(edgeCode.length);
  transitions.forEach((edges, state) => {
    let offset = edgeStart[state]!;
    for (let [code, child] of [...edges].sort((a, b) => a[0] - b[0])) {
      edgeCode[offset] = code;
      edgeTarget[offset++] = child;
    }
  });

  let edge = (state: number, code: number) => {
    let low = edgeStart[state]!;
    let high = edgeStart[state + 1]! - 1;

    while (low <= high) {
      let middle = (low + high) >> 1;
      let found = edgeCode[middle]!;
      if (found == code) return edgeTarget[middle]!;
      if (found < code) low = middle + 1;
      else high = middle - 1;
    }

    return -1;
  };

  let ringSize = 1;
  for (let d of depth) while (ringSize < d) ringSize *= 2;
  let ringMask = ringSize - 1;

  let find = (text: string) => {
    let matches: TermMatch[] = [];
    let state = 0;
    let previousWord = false;
    let previousSpace = false;

    // Runs of whitespace are read as one space, so the automaton sees fewer characters than the
    // text has: a ring of the text offsets of the last characters it read (at least as many as the
    // longest term) maps a match back to where it starts.
    let offsets = new Int32Array(ringSize);
    let read = 0;

    for (let i = 0; i < text.length; i++) {
      let raw = text.charCodeAt(i);
      let info = raw < 128 ? ascii[raw]! : infoOf(raw, normalize);
      let code = info & 0xffff;
      let word = (info & wordBit) != 0;

      let isSpace = !exact && code == space;
      if (isSpace && previousSpace) continue;
      previousSpace = isSpace;

      offsets[read & ringMask] = i;
      read++;

      while (state) {
        let next = edge(state, code);
        if (next >= 0) {
          state = next;
          break;
        }
        state = fail[state]!;
      }

      // A whole-word match can't start inside a word, so the trie is only entered from the root
      // at word starts (or on characters that are not part of words themselves).
      if (!state && !(wholeWord && word && previousWord)) {
        state = code < 128 ? root[code]! : Math.max(0, edge(0, code));
      }

      previousWord = word;
      if (!state) continue;

      let end = i + 1;
      if (wholeWord && end < text.length && isWord(text.charCodeAt(end))) continue;

      let output = termAt[state] != -1 ? state : outputLink[state]!;
      while (output) {
        let start = offsets[(read - depth[output]!) & ringMask]!;

        if (!wholeWord || start == 0 || !isWord(text.charCodeAt(start - 1))) {
          matches.push({ start, end, term: termAt[output]! });
          break;
        }

        output = outputLink[output]!;
      }
    }

    return matches;
  };

  return { terms: normalizedTerms, stateCount: transitions.length, find };
};
