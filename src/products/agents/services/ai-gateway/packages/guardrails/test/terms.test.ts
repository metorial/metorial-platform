import { describe, expect, it } from 'vitest';
import { createTermMatcher } from '../src';

let found = (
  terms: string[],
  text: string,
  options?: Parameters<typeof createTermMatcher>[1]
) =>
  createTermMatcher(terms, options)
    .find(text)
    .map(match => text.slice(match.start, match.end));

describe('createTermMatcher', () => {
  it('matches case-insensitively on whole words only', () => {
    expect(found(['acme'], 'ACME, Acme-Corp and acmes')).toEqual(['ACME', 'Acme']);
    expect(found(['falcon'], 'Project Falcon.')).toEqual(['Falcon']);
    expect(found(['falcon'], 'falconry')).toEqual([]);
    expect(found(['falcon'], 'superfalcon')).toEqual([]);
  });

  it('treats any whitespace in the text as the single space of a phrase', () => {
    expect(found(['project falcon'], 'PROJECT\nFALCON launch')).toEqual(['PROJECT\nFALCON']);
    expect(found(['  project   falcon '], 'about project falcon')).toEqual(['project falcon']);
  });

  it('reads runs of whitespace in the text as one space and reports where the match starts', () => {
    expect(found(['project falcon'], 'a  project \n\t falcon')).toEqual([
      'project \n\t falcon'
    ]);
    expect(found(['b c'], 'a  b   c   d')).toEqual(['b   c']);
    expect(found(['a b'], 'a b', { exact: true })).toEqual(['a b']);
    expect(found(['a b'], 'a  b', { exact: true })).toEqual([]);
  });

  it('folds the case of non-ASCII letters and keeps them inside words', () => {
    expect(found(['ärger'], 'Viel ÄRGER heute')).toEqual(['ÄRGER']);
    expect(found(['ärger'], 'verärgert')).toEqual([]);
  });

  it('finds every term in one pass and prefers the longest at a position', () => {
    expect(found(['york', 'new york', 'new'], 'from new york to york')).toEqual([
      'new',
      'new york',
      'york'
    ]);
    expect(found(['he', 'she', 'hers', 'his'], 'ushers his')).toEqual(['his']);
    expect(found(['he', 'she', 'hers', 'his'], 'she hers his he')).toEqual([
      'she',
      'hers',
      'his',
      'he'
    ]);
  });

  it('falls back to a shorter term when the longer one is not a whole word', () => {
    expect(found(['b c', 'ab c'], 'xab c')).toEqual([]);
    expect(found(['c', 'b c'], 'ab c')).toEqual(['c']);
  });

  it('matches exact values anywhere when asked to', () => {
    let options = { exact: true, wholeWord: false };

    expect(found(['Jane@Doe.org'], 'xJane@Doe.orgx jane@doe.org', options)).toEqual([
      'Jane@Doe.org'
    ]);
    expect(found(['a\r\nb'], 'a\r\nb a b', options)).toEqual(['a\r\nb']);
  });
});
