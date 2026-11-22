// @vitest-environment jsdom

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FileRows, ScopedFileDetailView, scopedAreaLabels } from './scopedFiles';

let files = [
  { id: 'f1', path: '/workspace/notes.md', size: 2048, updatedAt: new Date('2026-01-02') },
  { id: 'f2', path: '/workspace/data.json', size: 10, updatedAt: new Date('2026-01-03') }
];

describe('scoped file components', () => {
  it('renders a row with view and delete actions per file', () => {
    let html = renderToStaticMarkup(
      <FileRows files={files} emptyText="Nothing" onView={() => {}} onDelete={() => {}} />
    );

    expect(html).toContain('/workspace/notes.md');
    expect(html).toContain('/workspace/data.json');
    expect(html).toContain('2.0 KB');
    expect(html.match(/>View</g)).toHaveLength(2);
    expect(html.match(/>Delete</g)).toHaveLength(2);
    expect(html).not.toContain('Nothing');
  });

  it('renders the empty text when there are no files', () => {
    let html = renderToStaticMarkup(
      <FileRows
        files={[]}
        emptyText="No scratch files yet."
        onView={() => {}}
        onDelete={() => {}}
      />
    );

    expect(html).toContain('No scratch files yet.');
    expect(html).not.toContain('>View<');
  });

  it('shows text content with its area label and explains binary files', () => {
    let text = renderToStaticMarkup(
      <ScopedFileDetailView
        file={{
          path: '/memories/a.md',
          size: 5,
          content: { encoding: 'utf-8', data: 'hello' }
        }}
        areaLabel={scopedAreaLabels.project_memories}
        backLabel="All Memory Files"
        onBack={() => {}}
      />
    );
    let binary = renderToStaticMarkup(
      <ScopedFileDetailView
        file={{
          path: '/workspace/a.bin',
          size: 5,
          content: { encoding: 'base64', data: 'AAAA' }
        }}
        areaLabel={scopedAreaLabels.project_workspace}
        backLabel="All Files"
        onBack={() => {}}
      />
    );
    let empty = renderToStaticMarkup(
      <ScopedFileDetailView
        file={{ path: '/workspace/empty.md', size: 0 }}
        areaLabel={scopedAreaLabels.conversation_workspace}
        backLabel="All Files"
        onBack={() => {}}
      />
    );

    expect(text).toContain('Project Memory');
    expect(text).toContain('All Memory Files');
    expect(binary).toContain('cannot be previewed');
    expect(empty).toContain('This file is empty.');
    expect(empty).toContain('Scratch');
  });
});
