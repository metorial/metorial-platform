import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { auditAll, mergeDependencies } from './analyze';
import { collectCargo } from './collectors/cargo';
import { collectGo } from './collectors/go';
import { collectNpm } from './collectors/npm';
import { discoverSources } from './discover';
import { configSchema, resolveConfig } from './policy';
import { renderHtml, renderMarkdown, renderReport } from './render';
import type { Dependency, Ecosystem } from './types';

let usage = `Usage: bun main.ts <check|notices|all> [options]

  check     Audit every dependency against the license policy; exit 1 on denied licenses
  notices   Write the third-party notices documents and the JSON inventory
  all       Both

Options:
  --root <dir>         Repository root (default: current directory)
  --config <file>      Policy file (default: <root>/licenses.config.json, optional)
  --out <dir>          Output directory for notices (default: <root>/out/licenses)
  --only <list>        Comma separated ecosystems: npm,cargo,go
  --title <text>       Title of the notices document
  --install            Run bun install --frozen-lockfile --ignore-scripts where node_modules is missing
  --allow-incomplete   Write notices even when some packages are not installed
  --warnings-fail      Exit 1 on warnings and uninstalled packages as well`;

let parseArguments = (argv: string[]) => {
  let [command, ...rest] = argv;
  let options = new Map<string, string>();
  let flags = new Set<string>();

  for (let i = 0; i < rest.length; i++) {
    let argument = rest[i]!;
    if (!argument.startsWith('--'))
      throw new Error(`Unexpected argument ${argument}\n\n${usage}`);

    let name = argument.slice(2);
    if (name === 'warnings-fail' || name === 'install' || name === 'allow-incomplete')
      flags.add(name);
    else options.set(name, rest[++i] ?? '');
  }

  return { command, options, flags };
};

let main = async () => {
  let { command, options, flags } = parseArguments(process.argv.slice(2));
  if (command !== 'check' && command !== 'notices' && command !== 'all') {
    console.error(usage);
    process.exit(2);
  }

  let root = resolve(options.get('root') ?? process.cwd());
  let configPath = resolve(options.get('config') ?? join(root, 'licenses.config.json'));
  let out = resolve(options.get('out') ?? join(root, 'out/licenses'));
  let only = options.get('only')?.split(',') as Ecosystem[] | undefined;

  let parsed = existsSync(configPath)
    ? configSchema.validate(JSON.parse(readFileSync(configPath, 'utf8')))
    : configSchema.validate({});
  if (!parsed.success) {
    throw new Error(
      `Invalid ${configPath}: ${parsed.errors.map(error => `${error.path?.join('.') ?? ''} ${error.message}`).join('; ')}`
    );
  }

  let config = resolveConfig(parsed.value);
  let units = discoverSources(root, config.ignore).filter(
    unit => !only || only.includes(unit.ecosystem)
  );

  let collected: Dependency[] = [];
  for (let unit of units) {
    console.error(`Collecting ${unit.ecosystem}: ${relative(root, unit.lockfile)}`);
    if (
      unit.ecosystem === 'npm' &&
      flags.has('install') &&
      !existsSync(join(unit.directory, 'node_modules'))
    ) {
      let install = Bun.spawnSync(
        ['bun', 'install', '--frozen-lockfile', '--ignore-scripts'],
        {
          cwd: unit.directory,
          stdout: 'ignore',
          stderr: 'pipe'
        }
      );
      if (install.exitCode !== 0)
        throw new Error(
          `bun install failed in ${unit.directory}: ${install.stderr.toString().slice(-1500)}`
        );
    }
    let collector =
      unit.ecosystem === 'npm'
        ? collectNpm
        : unit.ecosystem === 'cargo'
          ? collectCargo
          : collectGo;
    collected.push(...collector(unit.lockfile));
  }

  let dependencies = mergeDependencies(collected, config);
  let findings = auditAll(config, root, dependencies);

  if (command !== 'notices') {
    let report = renderReport(findings);
    if (report) console.log(report);

    let unresolved = findings.filter(finding => !finding.dependency.resolved).length;
    let denied = findings.filter(finding => finding.level === 'deny').length;
    let warned = findings.filter(finding => finding.level === 'warn').length - unresolved;
    console.log(
      `${dependencies.length} dependencies from ${units.length} lockfiles: ${denied} denied, ${warned} warnings, ${unresolved} not installed`
    );

    if (denied || (flags.has('warnings-fail') && (warned || unresolved))) process.exitCode = 1;
  }

  if (command !== 'check') {
    let shipped = dependencies.filter(
      dependency => dependency.production || config.includeDevDependencies
    );
    let title = options.get('title') ?? 'Third-Party Notices';

    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'THIRD_PARTY_NOTICES.md'), renderMarkdown(shipped, title));
    writeFileSync(join(out, 'THIRD_PARTY_NOTICES.html'), renderHtml(shipped, title));
    writeFileSync(
      join(out, 'inventory.json'),
      JSON.stringify(
        findings.map(finding => ({
          ecosystem: finding.dependency.ecosystem,
          name: finding.dependency.name,
          version: finding.dependency.version,
          license: finding.license,
          level: finding.level,
          production: finding.dependency.production,
          resolved: finding.dependency.resolved,
          repository: finding.dependency.repository,
          sources: finding.dependency.sources.map(source => relative(root, source))
        })),
        null,
        2
      )
    );

    let missing = shipped.filter(dependency => !dependency.resolved).length;
    if (missing) {
      console.error(
        `${missing} packages are not installed, so the notices lack their license texts. Pass --install.`
      );
      if (!flags.has('allow-incomplete')) process.exitCode = 1;
    }

    console.error(`Wrote ${shipped.length} packages to ${relative(root, out) || out}`);
  }
};

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(2);
});
