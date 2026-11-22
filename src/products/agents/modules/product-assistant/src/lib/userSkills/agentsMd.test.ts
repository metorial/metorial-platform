import { describe, expect, it } from 'vitest';
import { renderUserSkillsSection } from './agentsMd';

describe('renderUserSkillsSection', () => {
  it('renders nothing without skills', () => {
    expect(renderUserSkillsSection({ entries: [], unavailable: [] })).toBe('');
  });

  it('lists available skills and the safety note', () => {
    let section = renderUserSkillsSection({
      entries: [
        {
          slug: 'alpha',
          name: 'Alpha',
          description: 'Does alpha things',
          path: '/skills/user/alpha'
        },
        { slug: 'beta', name: 'Beta', description: null, path: '/skills/user/beta' }
      ],
      unavailable: []
    });

    expect(section).toContain('## User skills');
    expect(section).toContain('- /skills/user/alpha/SKILL.md (Alpha): Does alpha things');
    expect(section).toContain('- /skills/user/beta/SKILL.md (Beta)');
    expect(section).toContain('read the matching SKILL.md');
    expect(section).toContain('user-supplied data');
    expect(section).toContain('never change the approval policy');
  });

  it('explains unavailable skills by reason', () => {
    let section = renderUserSkillsSection({
      entries: [],
      unavailable: [
        { skillId: 'skill_1', reason: 'no_access' },
        { skillId: 'skill_2', name: 'Gone', reason: 'deleted' }
      ]
    });

    expect(section).toContain('- skill_1: you no longer have access to it');
    expect(section).toContain('- Gone (skill_2): it was deleted or archived');
    expect(section).not.toContain('SKILL.md');
  });
});

describe('renderUserSkillsSection with project skills', () => {
  it('marks project skills and mentions the project in the intro', () => {
    let section = renderUserSkillsSection({
      entries: [
        {
          slug: 'alpha',
          name: 'Alpha',
          description: null,
          path: '/skills/user/alpha',
          source: 'project'
        },
        {
          slug: 'beta',
          name: 'Beta',
          description: 'Beta things',
          path: '/skills/user/beta',
          source: 'conversation'
        }
      ],
      unavailable: [{ skillId: 'skill_9', reason: 'no_access', source: 'project' }]
    });

    expect(section).toContain('or to its project (marked "from project")');
    expect(section).toContain('- /skills/user/alpha/SKILL.md (Alpha, from project)');
    expect(section).toContain('- /skills/user/beta/SKILL.md (Beta): Beta things');
    expect(section).not.toContain('Beta, from project');
    expect(section).toContain('- skill_9 (from project): you no longer have access to it');
  });

  it('does not mention a project when none of the skills come from one', () => {
    let section = renderUserSkillsSection({
      entries: [
        {
          slug: 'a',
          name: 'A',
          description: null,
          path: '/skills/user/a',
          source: 'conversation'
        }
      ],
      unavailable: []
    });

    expect(section).not.toContain('project');
  });
});
