import { InMemoryFs } from 'just-bash';
import { describe, expect, it } from 'vitest';
import { createDashboardSandbox } from './workspace';

let readOnly = (files: Record<string, string>) => {
  let fs = new InMemoryFs(files);
  return fs;
};

let create = async () =>
  await createDashboardSandbox({
    surface: 'member',
    agentsMd: '# test',
    workspaceFs: new InMemoryFs(),
    memoriesFs: new InMemoryFs(),
    extraMounts: [
      {
        mountPoint: '/skills/user',
        filesystem: readOnly({ '/my-skill/SKILL.md': 'user skill' })
      },
      { mountPoint: '/attachments', filesystem: readOnly({ '/notes.md': 'hello attachment' }) }
    ],
    catalog: { groups: [], operations: [], byKey: new Map(), apiVersion: 'x' } as any,
    client: { call: async () => ({ ok: true, status: 200, body: {} }) } as any
  });

let run = async (script: string) => {
  let { sandbox } = await create();
  return await sandbox.bash.exec(script);
};

describe('dashboard sandbox mounts', () => {
  it('reads attachments and user skills', async () => {
    let result = await run('cat /attachments/notes.md; cat /skills/user/my-skill/SKILL.md');
    expect(result.stdout).toContain('hello attachment');
    expect(result.stdout).toContain('user skill');
  });

  it('refuses writes to attachments, skills and agents.md', async () => {
    for (let target of [
      '/attachments/new.md',
      '/skills/user/my-skill/x.md',
      '/skills/x.md',
      '/agents.md'
    ]) {
      let outcome = await run(`echo hi > ${target}`).then(
        result => result.exitCode,
        () => 'rejected'
      );
      expect(outcome).not.toBe(0);
    }
  });

  it('copies from attachments and skills into the workspace but not into them', async () => {
    let result = await run(
      'cp /attachments/notes.md /workspace/notes.md && cp /skills/user/my-skill/SKILL.md /workspace/s.md && cat /workspace/notes.md /workspace/s.md'
    );
    expect(result.stdout).toContain('hello attachment');
    expect(result.stdout).toContain('user skill');

    let blocked = await run('cp /workspace/x /attachments/x').then(
      r => r.exitCode,
      () => 'rejected'
    );
    expect(blocked).not.toBe(0);
  });
});
