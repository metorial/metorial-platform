import { describe, expect, it } from 'vitest';
import {
  buildCreateProjectBody,
  buildUpdateProjectBody,
  describeProjectContents,
  filterVisibleProjects,
  getProjectDeletionDescription,
  getRemainingProjectFileSlots,
  isProjectFormChanged,
  pluralize,
  projectLimits,
  toProjectFormValues,
  validateProjectFileBatch
} from './projectRules';

let emptyCounts = {
  conversations: 0,
  files: 0,
  skills: 0,
  workspaceFiles: 0,
  memoryFiles: 0
};

describe('project rules', () => {
  it('pluralizes counts', () => {
    expect(pluralize(0, 'file')).toBe('0 files');
    expect(pluralize(1, 'file')).toBe('1 file');
    expect(pluralize(2, 'conversation')).toBe('2 conversations');
  });

  it('describes only the non-empty contents of a project', () => {
    expect(describeProjectContents(emptyCounts)).toBe('');
    expect(describeProjectContents({ ...emptyCounts, files: 1 })).toBe('1 file');
    expect(describeProjectContents({ ...emptyCounts, files: 1, skills: 2 })).toBe(
      '1 file and 2 skills'
    );
    expect(
      describeProjectContents({
        conversations: 3,
        files: 2,
        skills: 1,
        workspaceFiles: 4,
        memoryFiles: 5
      })
    ).toBe('3 conversations, 2 files, 1 skill, 4 workspace files and 5 memory files');
  });

  it('warns that deleting a project deletes its conversations and how to keep one', () => {
    let description = getProjectDeletionDescription({
      name: 'Launch',
      counts: { conversations: 3, files: 2, skills: 1, workspaceFiles: 4, memoryFiles: 5 }
    });

    expect(description).toContain('Launch contains 3 conversations, 2 files');
    expect(description).toContain('4 workspace files and 5 memory files');
    expect(description).toContain('also deletes its conversations');
    expect(description).toContain('move it out of the project first');
    expect(description).toContain('cannot be undone');
  });

  it('handles an empty project and a project without conversations', () => {
    let empty = getProjectDeletionDescription({ name: 'Empty', counts: emptyCounts });
    expect(empty).toContain('Empty is empty');
    expect(empty).toContain('also deletes its conversations');
    expect(empty).not.toContain('move it out');

    let filesOnly = getProjectDeletionDescription({
      name: 'Docs',
      counts: { ...emptyCounts, files: 2 }
    });
    expect(filesOnly).toContain('Docs contains 2 files');
    expect(filesOnly).not.toContain('move it out');
  });

  it('omits blank optional fields when creating', () => {
    expect(
      buildCreateProjectBody({ name: '  Launch  ', description: '  ', instructions: '' })
    ).toEqual({ name: 'Launch', description: undefined, instructions: undefined });

    expect(
      buildCreateProjectBody({ name: 'A', description: ' Notes ', instructions: ' Be brief ' })
    ).toEqual({ name: 'A', description: 'Notes', instructions: 'Be brief' });
  });

  it('sends blank strings when updating so fields can be cleared', () => {
    expect(
      buildUpdateProjectBody({ name: ' A ', description: '', instructions: '   ' })
    ).toEqual({ name: 'A', description: '', instructions: '' });
  });

  it('maps a project to form values and detects changes', () => {
    let project = { name: 'A', description: null, instructions: 'Be brief' };

    expect(toProjectFormValues(project)).toEqual({
      name: 'A',
      description: '',
      instructions: 'Be brief'
    });
    expect(toProjectFormValues(null)).toEqual({ name: '', description: '', instructions: '' });

    expect(isProjectFormChanged(toProjectFormValues(project), project)).toBe(false);
    expect(
      isProjectFormChanged(
        { ...toProjectFormValues(project), instructions: ' Be brief ' },
        project
      )
    ).toBe(false);
    expect(
      isProjectFormChanged({ ...toProjectFormValues(project), description: 'x' }, project)
    ).toBe(true);
  });

  it('counts remaining project file slots without going negative', () => {
    expect(getRemainingProjectFileSlots(0)).toBe(projectLimits.maxFiles);
    expect(getRemainingProjectFileSlots(projectLimits.maxFiles)).toBe(0);
    expect(getRemainingProjectFileSlots(projectLimits.maxFiles + 3)).toBe(0);
  });

  it('hides projects that are being deleted', () => {
    let projects = [
      { id: 'a', status: 'active' as const },
      { id: 'b', status: 'deleting' as const }
    ];

    expect(filterVisibleProjects(projects).map(project => project.id)).toEqual(['a']);
  });

  it('stops accepting project files at the project limit', () => {
    let files = [
      { name: 'a.md', size: 10 },
      { name: 'b.md', size: 10 },
      { name: 'c.md', size: 10 }
    ];

    let result = validateProjectFileBatch(files, projectLimits.maxFiles - 2);

    expect(result.accepted.map(entry => entry.file.name)).toEqual(['a.md', 'b.md']);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('c.md was not added');
  });

  it('reports unsupported project files and keeps the supported ones', () => {
    let result = validateProjectFileBatch(
      [
        { name: 'notes.md', size: 10, type: 'text/markdown' },
        { name: 'report.pdf', size: 10, type: 'application/pdf' }
      ],
      0
    );

    expect(result.accepted).toEqual([
      { file: { name: 'notes.md', size: 10, type: 'text/markdown' }, kind: 'text' }
    ]);
    expect(result.errors[0]).toContain('report.pdf cannot be attached');
  });
});
