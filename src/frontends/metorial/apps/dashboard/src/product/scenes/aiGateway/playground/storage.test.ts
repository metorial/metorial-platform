import { describe, expect, it } from 'vitest';
import { createAssistantMessage, createUserMessage } from './messages';
import {
  createPlaygroundState,
  parsePlaygroundState,
  serializePlaygroundState,
  stripImages
} from './storage';

describe('playground state storage', () => {
  it('round-trips and marks interrupted replies as cancelled', () => {
    let state = createPlaygroundState();
    state.compare = true;
    state.systemPrompt = 'Be brief.';
    state.panes[0].model = 'openai/gpt-5-mini';
    state.panes[0].messages = [
      createUserMessage('Hi'),
      { ...createAssistantMessage('openai/gpt-5-mini'), status: 'streaming', text: 'Hel' }
    ];

    let restored = parsePlaygroundState(serializePlaygroundState(state));

    expect(restored?.compare).toBe(true);
    expect(restored?.systemPrompt).toBe('Be brief.');
    expect(restored?.panes[0].model).toBe('openai/gpt-5-mini');
    expect(restored?.panes[0].messages[1]).toMatchObject({ status: 'cancelled', text: 'Hel' });
    expect(restored?.panes).toHaveLength(2);
  });

  it('rejects garbage and other versions', () => {
    expect(parsePlaygroundState(null)).toBeNull();
    expect(parsePlaygroundState('{')).toBeNull();
    expect(parsePlaygroundState(JSON.stringify({ version: 0 }))).toBeNull();
  });

  it('fills defaults for missing fields', () => {
    expect(parsePlaygroundState(JSON.stringify({ version: 1 }))).toEqual(
      createPlaygroundState()
    );
  });

  it('strips image data', () => {
    let state = createPlaygroundState();
    state.panes[0].messages = [
      createUserMessage('Look', [
        { id: 'i', name: 'a.png', mediaType: 'image/png', dataUrl: 'data:image/png;base64,AA' }
      ])
    ];

    expect(stripImages(state).panes[0].messages[0]).toMatchObject({ images: [] });
  });
});
