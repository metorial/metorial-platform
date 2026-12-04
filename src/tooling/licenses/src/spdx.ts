export type SpdxNode =
  | { type: 'id'; id: string; orLater: boolean }
  | { type: 'with'; license: SpdxNode; exception: string }
  | { type: 'and' | 'or'; left: SpdxNode; right: SpdxNode };

let deprecatedIds: Record<string, string> = {
  'GPL-2.0': 'GPL-2.0-only',
  'GPL-3.0': 'GPL-3.0-only',
  'LGPL-2.0': 'LGPL-2.0-only',
  'LGPL-2.1': 'LGPL-2.1-only',
  'LGPL-3.0': 'LGPL-3.0-only',
  'AGPL-3.0': 'AGPL-3.0-only',
  'GPL-2.0+': 'GPL-2.0-or-later',
  'GPL-3.0+': 'GPL-3.0-or-later',
  'LGPL-2.1+': 'LGPL-2.1-or-later',
  'LGPL-3.0+': 'LGPL-3.0-or-later',
  'AGPL-3.0+': 'AGPL-3.0-or-later',
  'Apache 2.0': 'Apache-2.0',
  Apache2: 'Apache-2.0',
  'Apache-2': 'Apache-2.0',
  BSD: 'BSD-3-Clause',
  Expat: 'MIT',
  UNLICENSED: 'UNLICENSED',
  Unlicense: 'Unlicense',
  'Public Domain': 'LicenseRef-PublicDomain'
};

export let normalizeLicenseId = (id: string) => {
  let trimmed = id.trim();
  let direct = deprecatedIds[trimmed];
  if (direct) return direct;

  let lower = trimmed.toLowerCase();
  let match = Object.keys(deprecatedIds).find(key => key.toLowerCase() === lower);
  return match ? deprecatedIds[match]! : trimmed;
};

let tokenize = (expression: string) =>
  expression.replace(/\(/g, ' ( ').replace(/\)/g, ' ) ').split(/\s+/).filter(Boolean);

export let parseSpdx = (input: string): SpdxNode => {
  let tokens = tokenize(input.replace(/\//g, ' OR '));
  let position = 0;

  let peek = () => tokens[position];
  let isKeyword = (token: string | undefined, word: string) => token?.toUpperCase() === word;

  let parseAtom = (): SpdxNode => {
    let token = tokens[position++];
    if (token === undefined)
      throw new Error(`Unexpected end of license expression "${input}"`);

    if (token === '(') {
      let inner = parseOr();
      if (tokens[position++] !== ')')
        throw new Error(`Missing ")" in license expression "${input}"`);
      return inner;
    }

    if (token === ')' || isKeyword(token, 'AND') || isKeyword(token, 'OR'))
      throw new Error(`Unexpected "${token}" in license expression "${input}"`);

    let orLater = token.endsWith('+');
    let id = normalizeLicenseId(orLater ? token.slice(0, -1) : token);
    let node: SpdxNode = { type: 'id', id, orLater };

    if (isKeyword(peek(), 'WITH')) {
      position++;
      let exception = tokens[position++];
      if (!exception) throw new Error(`Missing exception in license expression "${input}"`);
      node = { type: 'with', license: node, exception };
    }

    return node;
  };

  let parseAnd = (): SpdxNode => {
    let left = parseAtom();
    while (isKeyword(peek(), 'AND')) {
      position++;
      left = { type: 'and', left, right: parseAtom() };
    }
    return left;
  };

  let parseOr = (): SpdxNode => {
    let left = parseAnd();
    while (isKeyword(peek(), 'OR')) {
      position++;
      left = { type: 'or', left, right: parseAnd() };
    }
    return left;
  };

  let result = parseOr();
  if (position < tokens.length)
    throw new Error(`Unexpected "${tokens[position]}" in license expression "${input}"`);

  return result;
};

export let spdxIds = (node: SpdxNode): string[] =>
  node.type === 'id'
    ? [node.id]
    : node.type === 'with'
      ? spdxIds(node.license)
      : [...spdxIds(node.left), ...spdxIds(node.right)];

export let formatSpdx = (node: SpdxNode): string =>
  node.type === 'id'
    ? node.id + (node.orLater && !/-(only|or-later)$/.test(node.id) ? '+' : '')
    : node.type === 'with'
      ? `${formatSpdx(node.license)} WITH ${node.exception}`
      : `(${formatSpdx(node.left)} ${node.type.toUpperCase()} ${formatSpdx(node.right)})`;

export let displaySpdx = (expression: string) => {
  let formatted = formatSpdx(parseSpdx(expression));
  return formatted.startsWith('(') &&
    formatted.endsWith(')') &&
    !formatted.slice(1, -1).includes('(')
    ? formatted.slice(1, -1)
    : formatted;
};
