import { expect, test } from 'bun:test';
import { auditAll, effectiveLicense, mergeDependencies } from '../src/analyze';
import { evaluateLicense, resolveConfig, scopeFor } from '../src/policy';
import type { Dependency } from '../src/types';

let config = resolveConfig({});

let dependency = (overrides: Partial<Dependency>): Dependency => ({
  ecosystem: 'npm',
  name: 'example',
  version: '1.0.0',
  production: true,
  declaredLicense: 'MIT',
  repository: null,
  files: [],
  resolved: true,
  sources: ['/repo/bun.lock'],
  ...overrides
});

test('allows permissive licenses', () => {
  expect(evaluateLicense(config, 'distributed', 'MIT').level).toBe('allow');
  expect(evaluateLicense(config, 'distributed', 'BSD-3-Clause').level).toBe('allow');
});

test('denies GPL when distributed but only warns when hosted', () => {
  expect(evaluateLicense(config, 'distributed', 'GPL-3.0-only').level).toBe('deny');
  expect(evaluateLicense(config, 'hosted', 'GPL-3.0-only').level).toBe('warn');
});

test('denies AGPL in every scope', () => {
  expect(evaluateLicense(config, 'hosted', 'AGPL-3.0-or-later').level).toBe('deny');
});

test('OR picks the most permissive choice and AND the most restrictive', () => {
  expect(evaluateLicense(config, 'distributed', '(MIT OR GPL-3.0-only)').level).toBe('allow');
  expect(evaluateLicense(config, 'distributed', '(MIT AND GPL-3.0-only)').level).toBe('deny');
});

test('a WITH exception downgrades a denial to a warning', () => {
  expect(
    evaluateLicense(config, 'distributed', 'GPL-2.0-only WITH Classpath-exception-2.0').level
  ).toBe('warn');
});

test('unrecognized licenses are denied by default', () => {
  expect(evaluateLicense(config, 'distributed', 'Made-Up-1.0').level).toBe('deny');
  expect(
    evaluateLicense(resolveConfig({ unknown: 'warn' }), 'distributed', 'Made-Up-1.0').level
  ).toBe('warn');
});

test('uses the longest matching scope prefix', () => {
  let scoped = resolveConfig({
    scopes: { 'src/sandbox': 'hosted', 'src/sandbox/agent': 'distributed' }
  });

  expect(scopeFor(scoped, '/repo/src/sandbox/cosmos/Cargo.lock', '/repo')).toBe('hosted');
  expect(scopeFor(scoped, '/repo/src/sandbox/agent/Cargo.lock', '/repo')).toBe('distributed');
  expect(scopeFor(scoped, '/repo/bun.lock', '/repo')).toBe('distributed');
});

test('falls back to license file text when nothing is declared', () => {
  let found = dependency({
    declaredLicense: null,
    files: [
      {
        name: 'LICENSE',
        kind: 'license',
        text: 'Permission is hereby granted, free of charge, to any person obtaining a copy of this software'
      }
    ]
  });

  expect(effectiveLicense(found)).toBe('MIT');
});

test('SEE LICENSE IN is not a usable declaration', () => {
  expect(
    effectiveLicense(dependency({ declaredLicense: 'SEE LICENSE IN LICENSE.md' }))
  ).toBeNull();
});

test('approved exceptions allow a flagged package and overrides replace its license', () => {
  let flagged = dependency({ name: 'gpl-thing', declaredLicense: 'GPL-3.0-only' });
  let withException = resolveConfig({
    exceptions: [
      {
        ecosystem: 'npm',
        name: 'gpl-thing',
        reason: 'Only used in a CLI we do not ship',
        approvedBy: 'legal'
      }
    ]
  });
  let withOverride = resolveConfig({
    overrides: [
      {
        ecosystem: 'npm',
        name: 'gpl-thing',
        license: 'MIT',
        reason: 'Upstream confirmed MIT',
        approvedBy: 'legal'
      }
    ]
  });

  expect(auditAll(config, '/repo', [flagged])[0]!.level).toBe('deny');
  expect(auditAll(withException, '/repo', [flagged])[0]!.level).toBe('allow');
  expect(auditAll(withOverride, '/repo', [flagged])[0]!.level).toBe('allow');
});

test('exception names support globs', () => {
  let flagged = dependency({ name: '@vendor/tool-linux', declaredLicense: 'GPL-3.0-only' });
  let withGlob = resolveConfig({
    exceptions: [
      {
        ecosystem: 'npm',
        name: '@vendor/tool-*',
        reason: 'Vendor binaries',
        approvedBy: 'legal'
      }
    ]
  });

  expect(auditAll(withGlob, '/repo', [flagged])[0]!.level).toBe('allow');
});

test('development-only packages never fail the audit, only warn', () => {
  let dev = dependency({ declaredLicense: 'GPL-3.0-only', production: false });

  expect(auditAll(config, '/repo', [dev])[0]!.level).toBe('warn');
  expect(
    auditAll(resolveConfig({ includeDevDependencies: true }), '/repo', [dev])[0]!.level
  ).toBe('deny');
});

test('the strictest scope across lockfiles wins', () => {
  let scoped = resolveConfig({ scopes: { hosted: 'hosted' } });
  let shared = dependency({
    declaredLicense: 'GPL-3.0-only',
    sources: ['/repo/hosted/bun.lock', '/repo/shipped/bun.lock']
  });

  expect(auditAll(scoped, '/repo', [shared])[0]!.level).toBe('deny');
});

test('merging keeps one entry per package, preferring the resolved copy and first-party skips', () => {
  let merged = mergeDependencies(
    [
      dependency({ resolved: false, declaredLicense: null, sources: ['/a/bun.lock'] }),
      dependency({ production: false, sources: ['/b/bun.lock'] }),
      dependency({ name: '@metorial/ui' })
    ],
    resolveConfig({ firstParty: ['@metorial/*'] })
  );

  expect(merged).toHaveLength(1);
  expect(merged[0]!.resolved).toBe(true);
  expect(merged[0]!.declaredLicense).toBe('MIT');
  expect(merged[0]!.production).toBe(true);
  expect(merged[0]!.sources).toEqual(['/a/bun.lock', '/b/bun.lock']);
});
