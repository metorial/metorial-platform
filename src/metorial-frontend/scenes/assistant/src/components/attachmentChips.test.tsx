import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createComposerAttachment } from '../lib/attachmentUploads';
import { ComposerAttachmentChip, SkillChip, unavailableSkillHint } from './attachmentChips';

describe('attachment chips', () => {
  it('shows upload progress and an error state on composer chips', () => {
    let uploading = {
      ...createComposerAttachment({ localId: 'a', name: 'a.txt', size: 10, kind: 'text' }),
      progress: 0.42
    };
    let failed = { ...uploading, status: 'error' as const, error: 'Boom' };

    let uploadingHtml = renderToStaticMarkup(
      <ComposerAttachmentChip item={uploading} onRemove={() => {}} />
    );
    let failedHtml = renderToStaticMarkup(
      <ComposerAttachmentChip item={failed} onRemove={() => {}} />
    );

    expect(uploadingHtml).toContain('42%');
    expect(uploadingHtml).toContain('Remove a.txt');
    expect(failedHtml).toContain('data-tone="error"');
  });

  it('renders skill chips with a remove button, muting unavailable skills', () => {
    let available = renderToStaticMarkup(
      <SkillChip
        skill={{ skillId: 's1', name: 'Triage', available: true }}
        onRemove={() => {}}
      />
    );
    let unavailable = renderToStaticMarkup(
      <SkillChip skill={{ skillId: 's2', name: 'Old Skill', available: false }} />
    );

    expect(available).toContain('Triage');
    expect(available).toContain('Remove skill Triage');
    expect(available).toContain('data-tone="default"');
    expect(unavailable).toContain('Old Skill');
    expect(unavailable).toContain('data-tone="muted"');
    expect(unavailableSkillHint.length).toBeGreaterThan(0);
  });
});
