import { effectiveLicense } from './analyze';
import { copyrightLines, textFingerprint, withoutCopyright } from './license-files';
import type { Finding } from './policy';
import type { Dependency } from './types';

type Texts = { id: number; text: string; packages: number }[];

let escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

let buildEntries = (dependencies: Dependency[]) => {
  let textIds = new Map<string, number>();
  let texts: Texts = [];

  let intern = (raw: string) => {
    let body = withoutCopyright(raw).trim();
    let fingerprint = textFingerprint(body);
    let id = textIds.get(fingerprint);

    if (id === undefined) {
      id = texts.length + 1;
      textIds.set(fingerprint, id);
      texts.push({ id, text: body, packages: 0 });
    }

    texts[id - 1]!.packages++;
    return id;
  };

  let entries = dependencies.map(dependency => {
    let licenseFiles = dependency.files.filter(file => file.kind === 'license');
    let notices = dependency.files.filter(file => file.kind === 'notice');

    return {
      dependency,
      license: effectiveLicense(dependency) ?? 'UNKNOWN',
      copyrights: [...new Set(licenseFiles.flatMap(file => copyrightLines(file.text)))],
      textIds: [...new Set(licenseFiles.map(file => intern(file.text)))],
      notices: notices.map(file => ({ name: file.name, text: file.text.trim() }))
    };
  });

  return { entries, texts };
};

let ecosystemLabel = { npm: 'npm', cargo: 'Rust crates', go: 'Go modules' } as const;

export let renderMarkdown = (dependencies: Dependency[], title: string) => {
  let { entries, texts } = buildEntries(dependencies);

  let counts = new Map<string, number>();
  for (let entry of entries) counts.set(entry.license, (counts.get(entry.license) ?? 0) + 1);

  let lines: string[] = [
    `# ${title}`,
    '',
    `This product includes ${entries.length} third-party software packages. Each is listed below with its license, copyright notices and, where the package ships one, its NOTICE file. Full license texts follow the package list.`,
    '',
    '## Licenses in use',
    '',
    '| License | Packages |',
    '| --- | ---: |',
    ...[...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([license, count]) => `| ${license} | ${count} |`),
    ''
  ];

  for (let ecosystem of ['npm', 'cargo', 'go'] as const) {
    let group = entries.filter(entry => entry.dependency.ecosystem === ecosystem);
    if (!group.length) continue;

    lines.push(`## ${ecosystemLabel[ecosystem]} (${group.length})`, '');

    for (let entry of group) {
      let { dependency } = entry;
      lines.push(`### ${dependency.name} ${dependency.version}`, '');
      lines.push(`- License: ${entry.license}`);
      if (dependency.repository) lines.push(`- Source: ${dependency.repository}`);
      for (let copyright of entry.copyrights) lines.push(`- ${copyright}`);
      if (entry.textIds.length)
        lines.push(
          `- License text: ${entry.textIds.map(id => `[${id}](#license-text-${id})`).join(', ')}`
        );
      else
        lines.push(
          '- License text: not shipped with the package; see the license identifier above'
        );

      for (let notice of entry.notices) {
        lines.push(
          '',
          `<details><summary>${notice.name}</summary>`,
          '',
          '```text',
          notice.text,
          '```',
          '',
          '</details>'
        );
      }

      lines.push('');
    }
  }

  lines.push('## License texts', '');
  for (let text of texts) {
    lines.push(
      `<a id="license-text-${text.id}"></a>`,
      '',
      `### License text ${text.id}`,
      '',
      '```text',
      text.text,
      '```',
      ''
    );
  }

  return lines.join('\n');
};

export let renderHtml = (dependencies: Dependency[], title: string) => {
  let { entries, texts } = buildEntries(dependencies);

  let body = entries
    .map(entry => {
      let { dependency } = entry;
      return `<section><h3>${escapeHtml(dependency.name)} ${escapeHtml(dependency.version)}</h3><ul><li>License: ${escapeHtml(entry.license)}</li>${
        dependency.repository ? `<li>Source: ${escapeHtml(dependency.repository)}</li>` : ''
      }${entry.copyrights.map(line => `<li>${escapeHtml(line)}</li>`).join('')}${
        entry.textIds.length
          ? `<li>License text: ${entry.textIds.map(id => `<a href="#license-text-${id}">${id}</a>`).join(', ')}</li>`
          : ''
      }</ul>${entry.notices
        .map(
          notice =>
            `<details><summary>${escapeHtml(notice.name)}</summary><pre>${escapeHtml(notice.text)}</pre></details>`
        )
        .join('')}</section>`;
    })
    .join('\n');

  let textSections = texts
    .map(
      text =>
        `<section id="license-text-${text.id}"><h3>License text ${text.id}</h3><pre>${escapeHtml(text.text)}</pre></section>`
    )
    .join('\n');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>body{font:14px/1.5 system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem}pre{white-space:pre-wrap;background:#f5f5f5;padding:.75rem}section{margin-bottom:1.25rem}</style></head><body><h1>${escapeHtml(title)}</h1><p>This product includes ${entries.length} third-party software packages.</p><h2>Packages</h2>${body}<h2>License texts</h2>${textSections}</body></html>`;
};

export let renderReport = (findings: Finding[]) => {
  let lines: string[] = [];
  let unresolved = findings.filter(finding => !finding.dependency.resolved);

  for (let level of ['deny', 'warn'] as const) {
    let group = findings.filter(
      finding => finding.level === level && finding.dependency.resolved
    );
    if (!group.length) continue;

    lines.push(`${level === 'deny' ? 'Denied' : 'Warnings'} (${group.length})`, '');
    for (let finding of group) {
      let { dependency } = finding;
      lines.push(
        `  [${dependency.ecosystem}] ${dependency.name}@${dependency.version}  ${finding.license}${dependency.production ? '' : '  (dev only)'}`,
        `      ${finding.reason}`,
        `      used by: ${[...new Set(dependency.sources)].slice(0, 3).join(', ')}${dependency.sources.length > 3 ? ', …' : ''}`
      );
    }
    lines.push('');
  }

  if (unresolved.length) {
    let perLockfile = new Map<string, number>();
    for (let finding of unresolved)
      for (let source of new Set(finding.dependency.sources))
        perLockfile.set(source, (perLockfile.get(source) ?? 0) + 1);

    lines.push(
      `Not installed (${unresolved.length}): licenses could not be read. Install dependencies first or pass --install.`,
      ...[...perLockfile.entries()].map(([source, count]) => `  ${count}  ${source}`),
      ''
    );
  }

  return lines.join('\n');
};
