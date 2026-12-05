import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

let ossRoot = resolve(import.meta.dir, '../../..');

let scanDirs = ['src'];

let integrationsPrefix = 'src/products/integrations/';

let subspaceDbPackage = '@metorial-subspace/db';

let enterpriseScopes = ['@metorial-enterprise/', '@metorial-horizon/', '@metorial-genesis/'];

let ignoredDirs = new Set([
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  'generated',
  '.git',
  '.turbo',
  '.next',
  '.control',
  '.data',
  '.cache'
]);

let testDirs = new Set(['e2e', 'test', 'tests', '__tests__', '__mocks__', 'fixtures']);

let sourceFilePattern = /\.(?:[cm]?[jt]sx?)$/;

let testFilePattern = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

let importPatterns = [
  /\b(?:import|export)\s+(?:type\s+)?[\w*{}\s,$]*?\bfrom\s*['"]([^'"\n]+)['"]/g,
  /\bimport\s*['"]([^'"\n]+)['"]/g,
  /\b(?:import|require)\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g
];

type Rule =
  'subspace-db' | 'deep-import' | 'cross-package-relative' | 'oss-imports-enterprise';

let rules: Rule[] = [
  'subspace-db',
  'deep-import',
  'cross-package-relative',
  'oss-imports-enterprise'
];

let ruleDescriptions: Record<Rule, string> = {
  'subspace-db': `${subspaceDbPackage} imported outside ${integrationsPrefix}**`,
  'deep-import': "import into another package's src/ instead of its index",
  'cross-package-relative': "relative import that reaches into another package's directory",
  'oss-imports-enterprise': 'OSS file importing enterprise code'
};

type Violation = { rule: Rule; file: string; specifier: string; line: number; pkg: string };

type Allowlist = {
  sanctioned: Partial<Record<Rule, string[]>>;
  violations: Partial<Record<Rule, Record<string, string[]>>>;
};

let parseArgs = (argv: string[]) => {
  let args = {
    root: ossRoot,
    allowlist: undefined as string | undefined,
    mode: 'check' as 'check' | 'write' | 'prune',
    summary: false
  };

  for (let i = 0; i < argv.length; i++) {
    let arg = argv[i];
    if (arg === '--root') args.root = resolve(argv[++i]!);
    else if (arg === '--allowlist') args.allowlist = resolve(argv[++i]!);
    else if (arg === '--write-allowlist' || arg === '--update') args.mode = 'write';
    else if (arg === '--prune') args.mode = 'prune';
    else if (arg === '--summary') args.summary = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }

  return {
    ...args,
    allowlist: args.allowlist ?? join(import.meta.dir, 'allowlist.json')
  };
};

let walk = (dir: string, onFile: (path: string) => void) => {
  for (let entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (ignoredDirs.has(entry.name)) continue;
      walk(join(dir, entry.name), onFile);
    } else if (entry.isFile()) {
      onFile(join(dir, entry.name));
    }
  }
};

let indexPackages = (root: string) => {
  let packagesByDir = new Map<string, string>();

  walk(root, path => {
    if (!path.endsWith(`${sep}package.json`)) return;

    try {
      let name = JSON.parse(readFileSync(path, 'utf8')).name;
      if (typeof name === 'string') packagesByDir.set(dirname(path), name);
    } catch {}
  });

  return {
    packagesByDir,
    names: new Set(packagesByDir.values())
  };
};

let findPackageDir = (path: string, root: string, packagesByDir: Map<string, string>) => {
  let current = path;

  while (current.startsWith(root)) {
    if (packagesByDir.has(current)) return current;

    let parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return undefined;
};

let isTestFile = (relativePath: string) =>
  testFilePattern.test(relativePath) ||
  relativePath.split('/').some(part => testDirs.has(part));

let splitSpecifier = (specifier: string) => {
  let parts = specifier.split('/');
  let nameLength = specifier.startsWith('@') ? 2 : 1;

  return {
    name: parts.slice(0, nameLength).join('/'),
    subpath: parts.slice(nameLength).join('/')
  };
};

let regexPrecedingChars = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';']);

// Blanks out comments (keeping newlines, so line numbers hold) while leaving string, template and
// regex literals intact, so neither a `/*` inside a string nor a trailing `// note` inside a
// multi-line import hides an import from the patterns.
let stripComments = (source: string) => {
  let out = '';
  let i = 0;
  let lastSignificant = '';

  let copyQuoted = (quote: string) => {
    let start = i++;
    while (i < source.length && source[i] !== quote) {
      if (source[i] === '\\') i++;
      else if (quote !== '`' && source[i] === '\n') break;
      i++;
    }
    i++;
    out += source.slice(start, i);
  };

  while (i < source.length) {
    let char = source[i]!;
    let next = source[i + 1];

    if (char === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }

    if (char === '/' && next === '*') {
      let end = source.indexOf('*/', i + 2);
      let stop = end === -1 ? source.length : end + 2;
      out += source.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }

    if (char === '"' || char === "'" || char === '`') {
      copyQuoted(char);
      lastSignificant = char;
      continue;
    }

    if (char === '/' && (lastSignificant === '' || regexPrecedingChars.has(lastSignificant))) {
      let start = i++;
      let inClass = false;
      while (i < source.length && source[i] !== '\n') {
        if (source[i] === '\\') i++;
        else if (source[i] === '[') inClass = true;
        else if (source[i] === ']') inClass = false;
        else if (source[i] === '/' && !inClass) break;
        i++;
      }
      i++;
      out += source.slice(start, i);
      lastSignificant = '/';
      continue;
    }

    if (!/\s/.test(char)) lastSignificant = char;
    out += char;
    i++;
  }

  return out;
};

let extractImports = (source: string) => {
  let stripped = stripComments(source);

  let found: { specifier: string; line: number }[] = [];

  for (let pattern of importPatterns) {
    for (let match of stripped.matchAll(pattern)) {
      let line = stripped.slice(0, match.index).split('\n').length;
      found.push({ specifier: match[1]!, line });
    }
  }

  return found;
};

let collectViolations = (root: string) => {
  let isOss = root === ossRoot;
  let { packagesByDir, names } = indexPackages(root);
  let violations: Violation[] = [];

  for (let scanDir of scanDirs) {
    let absoluteScanDir = join(root, scanDir);
    if (!existsSync(absoluteScanDir)) continue;

    walk(absoluteScanDir, path => {
      if (!sourceFilePattern.test(path) || path.endsWith('.d.ts')) return;

      let file = relative(root, path).split(sep).join('/');
      if (isTestFile(file)) return;

      let packageDir = findPackageDir(dirname(path), root, packagesByDir);
      let pkg = packageDir ? packagesByDir.get(packageDir)! : '(none)';
      let seen = new Set<string>();

      let report = (rule: Rule, specifier: string, line: number) => {
        let key = `${rule}\0${specifier}`;
        if (seen.has(key)) return;
        seen.add(key);
        violations.push({ rule, file, specifier, line, pkg });
      };

      for (let { specifier, line } of extractImports(readFileSync(path, 'utf8'))) {
        if (specifier.startsWith('.')) {
          let target = resolve(dirname(path), specifier);

          if (isOss && !target.startsWith(root + sep)) {
            report('oss-imports-enterprise', specifier, line);
            continue;
          }

          let targetPackageDir = findPackageDir(target, root, packagesByDir);
          if (packageDir && targetPackageDir && targetPackageDir !== packageDir) {
            report('cross-package-relative', specifier, line);
          }

          continue;
        }

        let { name, subpath } = splitSpecifier(specifier);

        if (name === subspaceDbPackage && !file.startsWith(integrationsPrefix)) {
          report('subspace-db', specifier, line);
        }

        if (isOss && enterpriseScopes.some(scope => specifier.startsWith(scope))) {
          report('oss-imports-enterprise', specifier, line);
        }

        if (
          names.has(name) &&
          name !== pkg &&
          (subpath === 'src' || subpath.startsWith('src/'))
        ) {
          report('deep-import', specifier, line);
        }
      }
    });
  }

  return violations.sort(
    (a, b) =>
      a.rule.localeCompare(b.rule) ||
      a.file.localeCompare(b.file) ||
      a.specifier.localeCompare(b.specifier)
  );
};

let readAllowlist = (path: string): Allowlist => {
  if (!existsSync(path)) return { sanctioned: {}, violations: {} };

  let parsed = JSON.parse(readFileSync(path, 'utf8'));

  return {
    sanctioned: parsed.sanctioned ?? {},
    violations: parsed.violations ?? {}
  };
};

let matchesPrefixPattern = (file: string, pattern: string) => {
  let escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*');
  return new RegExp(`^${escaped}`).test(file);
};

let isSanctioned = (allowlist: Allowlist, violation: Violation) =>
  (allowlist.sanctioned[violation.rule] ?? []).some(pattern =>
    matchesPrefixPattern(violation.file, pattern)
  );

let isAllowed = (allowlist: Allowlist, rule: Rule, file: string, specifier: string) =>
  allowlist.violations[rule]?.[file]?.includes(specifier) ?? false;

let buildAllowlistViolations = (violations: Violation[]) => {
  let result: Allowlist['violations'] = {};

  for (let violation of violations) {
    let byFile = (result[violation.rule] ??= {});
    (byFile[violation.file] ??= []).push(violation.specifier);
  }

  return result;
};

let writeAllowlist = (path: string, allowlist: Allowlist) => {
  let ordered: Allowlist = { sanctioned: allowlist.sanctioned, violations: {} };

  for (let rule of rules) {
    let byFile = allowlist.violations[rule];
    if (byFile && Object.keys(byFile).length) ordered.violations[rule] = byFile;
  }

  writeFileSync(path, JSON.stringify(ordered, null, 2) + '\n');
};

let printSummary = (violations: Violation[]) => {
  for (let rule of rules) {
    let ofRule = violations.filter(violation => violation.rule === rule);
    if (!ofRule.length) continue;

    let byPackage = new Map<string, number>();
    for (let violation of ofRule) {
      byPackage.set(violation.pkg, (byPackage.get(violation.pkg) ?? 0) + 1);
    }

    console.log(`\n${rule}: ${ofRule.length} (${ruleDescriptions[rule]})`);
    for (let [pkg, count] of [...byPackage].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    )) {
      console.log(`  ${String(count).padStart(4)}  ${pkg}`);
    }
  }
};

let main = () => {
  let args = parseArgs(process.argv.slice(2));
  let allowlist = readAllowlist(args.allowlist);
  let relativeAllowlistPath = relative(process.cwd(), args.allowlist);
  let allowlistPath = relativeAllowlistPath.startsWith('..')
    ? args.allowlist
    : relativeAllowlistPath;
  let violations = collectViolations(args.root).filter(
    violation => !isSanctioned(allowlist, violation)
  );

  if (args.summary) printSummary(violations);

  if (args.mode === 'write') {
    writeAllowlist(args.allowlist, {
      ...allowlist,
      violations: buildAllowlistViolations(violations)
    });
    console.log(`Wrote ${violations.length} allow-listed violations to ${allowlistPath}`);
    return;
  }

  let unlisted = violations.filter(
    violation => !isAllowed(allowlist, violation.rule, violation.file, violation.specifier)
  );

  let occurring = new Set(
    violations.map(violation => `${violation.rule}\0${violation.file}\0${violation.specifier}`)
  );

  let stale: { rule: Rule; file: string; specifier: string }[] = [];
  for (let rule of rules) {
    for (let [file, specifiers] of Object.entries(allowlist.violations[rule] ?? {})) {
      for (let specifier of specifiers) {
        if (!occurring.has(`${rule}\0${file}\0${specifier}`))
          stale.push({ rule, file, specifier });
      }
    }
  }

  if (args.mode === 'prune') {
    let kept = violations.filter(violation =>
      isAllowed(allowlist, violation.rule, violation.file, violation.specifier)
    );
    writeAllowlist(args.allowlist, {
      ...allowlist,
      violations: buildAllowlistViolations(kept)
    });
    console.log(`Removed ${stale.length} stale entries from ${allowlistPath}`);
    if (!unlisted.length) return;
  }

  if (unlisted.length) {
    console.error(`\nModule boundary violations (${unlisted.length}):`);
    for (let rule of rules) {
      let ofRule = unlisted.filter(violation => violation.rule === rule);
      if (!ofRule.length) continue;

      console.error(`\n  ${rule}: ${ruleDescriptions[rule]}`);
      for (let violation of ofRule) {
        console.error(`    ${violation.file}:${violation.line}  ${violation.specifier}`);
      }
    }
    console.error("\nImport through the owning module's exported services instead.");
  }

  if (args.mode !== 'prune' && stale.length) {
    console.error(`\nStale allow-list entries (${stale.length}) in ${allowlistPath}:`);
    for (let entry of stale)
      console.error(`    [${entry.rule}] ${entry.file}  ${entry.specifier}`);
    console.error(
      `\nThe allow-list may only shrink. Remove these entries, or run this check with --prune.`
    );
  }

  if (unlisted.length || (args.mode !== 'prune' && stale.length)) process.exit(1);

  console.log(
    `Module boundaries OK (${violations.length} allow-listed violations remaining in ${allowlistPath})`
  );
};

main();
