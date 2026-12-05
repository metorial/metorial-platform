import { describe, expect, it, vi } from 'vitest';

vi.mock('@metorial/presenters', () => ({
  chatEventPresenter: {},
  organizationPresenter: {}
}));

import { chatEvents, webhookEvents } from '.';

describe('webhookEvents', () => {
  it('declares a description for every event type', () => {
    for (let definition of Object.values(webhookEvents)) {
      expect(definition.description).toEqual(expect.any(String));
      expect(definition.description.length).toBeGreaterThan(0);
    }
  });

  it('only exposes system events', () => {
    expect(Object.keys(webhookEvents)).toContain('organization.created');
    expect(Object.keys(webhookEvents)).not.toContain('chat.message.received');
  });

  it('exposes the AI gateway events', () => {
    expect(Object.keys(webhookEvents)).toEqual(
      expect.arrayContaining([
        'ai_gateway.limit.tripped',
        'ai_gateway.provider_connection.status_changed',
        'ai_gateway.log_drain.paused'
      ])
    );
  });

  it('keys every event by its name', () => {
    for (let [key, definition] of Object.entries(webhookEvents)) {
      expect(definition.name).toBe(key);
    }
  });
});

describe('chatEvents', () => {
  it('retains chat events in their own catalog', () => {
    expect(Object.keys(chatEvents)).toContain('chat.message.received');
  });
});
