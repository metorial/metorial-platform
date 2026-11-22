import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

let upstreamRepoUrl = 'https://github.com/metorial/skills';
let droppedSkills = ['metorial-getting-started'];
let skillDirectoryPattern = /^metorial-[a-z0-9-]+$/;
let skillsSiteLinkPatterns = [
  /https?:\/\/skills\.metorial\.com\/?/g,
  /https?:\/\/github\.com\/metorial\/skills\/blob\/[^/\s)`]+\//g
];
let remoteFetchNoticePattern = /^> \*\*Not installed locally\?\*\*/;

let packageRoot = path.resolve(import.meta.dir, '..');
let upstreamTargetDir = path.join(packageRoot, 'skills');
let localSkillsDir = path.join(packageRoot, 'agent-skills');
let bundlePath = path.join(packageRoot, 'src', 'bundle.generated.ts');

type SkillSource = 'upstream' | 'local';

interface CollectedSkill {
  name: string;
  description: string;
  source: SkillSource;
  files: Record<string, string>;
}

let run = (cmd: string[], cwd?: string) => {
  let result = Bun.spawnSync(cmd, { cwd, stdout: 'pipe', stderr: 'pipe' });
  if (result.exitCode !== 0) {
    throw new Error(`${cmd.join(' ')} failed: ${result.stderr.toString().trim()}`);
  }

  return result.stdout.toString().trim();
};

let listFilesRecursive = async (root: string, dir = ''): Promise<string[]> => {
  let entries = await fs.readdir(path.join(root, dir), { withFileTypes: true });
  let files: string[] = [];

  for (let entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    let relative = dir ? `${dir}/${entry.name}` : entry.name;

    if (entry.isDirectory()) files.push(...(await listFilesRecursive(root, relative)));
    else if (entry.isFile()) files.push(relative);
  }

  return files;
};

export let rewriteSkillsSiteLinks = (content: string) =>
  skillsSiteLinkPatterns.reduce((text, pattern) => text.replace(pattern, '/skills/'), content);

export let transformUpstreamMarkdown = (content: string) => {
  let droppedLinkPrefixes = droppedSkills.map(skill => `/skills/${skill}/`);
  let inFence = false;
  let output: string[] = [];

  for (let rawLine of content.split('\n')) {
    let line = rewriteSkillsSiteLinks(rawLine);
    if (line.trimStart().startsWith('```')) inFence = !inFence;

    if (!inFence) {
      if (remoteFetchNoticePattern.test(line)) continue;
      if (droppedLinkPrefixes.some(prefix => line.includes(prefix))) continue;
    }

    output.push(line);
  }

  return `${output
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()}\n`;
};

let parseFrontmatter = (content: string, file: string) => {
  let match = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) throw new Error(`${file}: missing frontmatter`);

  let fields: Record<string, string> = {};
  for (let line of match[1].split('\n')) {
    let field = line.match(/^([a-zA-Z_-]+):\s*(.*)$/);
    if (!field) continue;

    let value = field[2].trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    fields[field[1]] = value;
  }

  if (!fields.name || !fields.description) {
    throw new Error(`${file}: frontmatter needs name and description`);
  }

  return { name: fields.name, description: fields.description };
};

let cloneUpstream = async (ref: string) => {
  let dir = await fs.mkdtemp(path.join(os.tmpdir(), 'metorial-skills-'));
  run(['git', 'clone', '--quiet', '--depth', '1', '--branch', ref, upstreamRepoUrl, dir]);
  return dir;
};

let vendorUpstream = async (sourceDir: string) => {
  let sha = run(['git', '-C', sourceDir, 'rev-parse', 'HEAD']);
  let committedAt = run(['git', '-C', sourceDir, 'log', '-1', '--format=%cI']);

  let skillDirs = (await fs.readdir(sourceDir, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && skillDirectoryPattern.test(entry.name))
    .map(entry => entry.name)
    .filter(name => !droppedSkills.includes(name))
    .sort();

  if (!skillDirs.length) throw new Error(`${sourceDir}: no metorial-* skill directories found`);

  await fs.rm(upstreamTargetDir, { recursive: true, force: true });
  await fs.mkdir(upstreamTargetDir, { recursive: true });

  for (let skill of skillDirs) {
    let files = (await listFilesRecursive(path.join(sourceDir, skill))).filter(file =>
      file.endsWith('.md')
    );

    for (let file of files) {
      let content = await fs.readFile(path.join(sourceDir, skill, file), 'utf8');
      let target = path.join(upstreamTargetDir, skill, file);

      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, transformUpstreamMarkdown(content));
    }
  }

  await fs.copyFile(path.join(sourceDir, 'LICENSE'), path.join(upstreamTargetDir, 'LICENSE'));
  await fs.writeFile(
    path.join(upstreamTargetDir, 'SOURCE.md'),
    renderSourceNote({ sha, committedAt, skills: skillDirs })
  );

  return { sha, skills: skillDirs };
};

let renderSourceNote = (d: { sha: string; committedAt: string; skills: string[] }) =>
  `# Source

Vendored from ${upstreamRepoUrl} under the Apache License 2.0 (see \`LICENSE\`).

- Commit: \`${d.sha}\`
- Committed at: ${d.committedAt}
- Skills: ${d.skills.map(skill => `\`${skill}\``).join(', ')}

Changes made while vendoring, by \`scripts/sync-metorial-skills.ts\`:

- Dropped ${droppedSkills.map(skill => `\`${skill}\``).join(', ')} (CLI signup flow, not
  applicable to an agent running inside the dashboard).
- Rewrote links into the skills site (\`https://skills.metorial.com/<skill>/<path>\` and the
  GitHub mirror) to the agent's read-only mount, \`/skills/<skill>/<path>\`.
- Removed the "Not installed locally?" remote-fetch notices and lines that only link to dropped
  skills.

Do not edit files in this directory by hand: re-run \`bun run sync\`. Agent-specific skills live
in \`../agent-skills\` and are never touched by a sync.
`;

let collectSkills = async (root: string, source: SkillSource) => {
  let entries = await fs.readdir(root, { withFileTypes: true });
  let skills: CollectedSkill[] = [];

  for (let entry of entries.filter(e => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    let skillDir = path.join(root, entry.name);
    let filePaths = await listFilesRecursive(skillDir);
    if (!filePaths.includes('SKILL.md')) throw new Error(`${skillDir}: missing SKILL.md`);

    let orderedPaths = ['SKILL.md', ...filePaths.filter(file => file !== 'SKILL.md')];
    let files: Record<string, string> = {};
    for (let file of orderedPaths) files[file] = await fs.readFile(path.join(skillDir, file), 'utf8');

    let frontmatter = parseFrontmatter(files['SKILL.md'], path.join(skillDir, 'SKILL.md'));
    if (frontmatter.name !== entry.name) {
      throw new Error(`${skillDir}: frontmatter name "${frontmatter.name}" does not match directory`);
    }

    skills.push({ ...frontmatter, source, files });
  }

  return skills;
};

let writeBundle = async () => {
  let skills = [
    ...(await collectSkills(upstreamTargetDir, 'upstream')),
    ...(await collectSkills(localSkillsDir, 'local'))
  ];

  let byName: Record<string, CollectedSkill> = {};
  for (let skill of skills) {
    if (byName[skill.name]) throw new Error(`Duplicate skill name: ${skill.name}`);
    byName[skill.name] = skill;
  }

  await fs.writeFile(
    bundlePath,
    `// Generated by scripts/sync-metorial-skills.ts from skills/ and agent-skills/. Do not edit.
import type { VendoredSkill } from './types';

export let vendoredSkills: Record<string, VendoredSkill> = ${JSON.stringify(byName, null, 2)};
`
  );

  try {
    run(['bunx', 'prettier', '--write', bundlePath], packageRoot);
  } catch (err) {
    console.warn(`Could not format ${bundlePath}: ${(err as Error).message}`);
  }

  return skills;
};

let main = async () => {
  let { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      source: { type: 'string' },
      ref: { type: 'string', default: 'main' },
      'bundle-only': { type: 'boolean', default: false }
    }
  });

  if (!values['bundle-only']) {
    let sourceDir = values.source ? path.resolve(values.source) : await cloneUpstream(values.ref!);

    try {
      let result = await vendorUpstream(sourceDir);
      console.log(`Vendored ${result.skills.length} skills at ${result.sha}`);
    } finally {
      if (!values.source) await fs.rm(sourceDir, { recursive: true, force: true });
    }
  }

  let skills = await writeBundle();
  console.log(`Bundled ${skills.length} skills into ${path.relative(packageRoot, bundlePath)}`);
};

if (import.meta.main) await main();
