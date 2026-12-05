import { describe, expect, it, vi } from 'vitest';

let recordEvent = vi.hoisted(() => vi.fn());

vi.mock('@mtsrc/ai-gateway-module-drains', () => ({
  gatewayEventService: { recordEvent }
}));

let { isWebhookStatusChange, recordStatusChangeEvent } =
  await import('../src/lib/statusEvent');

let connection = (status: string, statusMessage: string | null = null) =>
  ({ id: 'agpc_1', instanceOid: 7n, status, statusMessage }) as any;

describe('recordStatusChangeEvent', () => {
  it('writes the change to the outbox', async () => {
    recordEvent.mockClear();
    await recordStatusChangeEvent({
      previous: connection('valid'),
      connection: connection('invalid', 'Invalid API key')
    });

    expect(recordEvent).toHaveBeenCalledWith({
      instance: { oid: 7n },
      type: 'ai_gateway.provider_connection.status_changed',
      payload: {
        connectionId: 'agpc_1',
        previousStatus: 'valid',
        status: 'invalid',
        statusMessage: 'Invalid API key'
      }
    });
  });

  it('skips changes webhooks do not report', async () => {
    recordEvent.mockClear();
    await recordStatusChangeEvent({
      previous: connection('pending'),
      connection: connection('valid')
    });

    expect(recordEvent).not.toHaveBeenCalled();
  });
});

describe('isWebhookStatusChange', () => {
  it('fires when a connection flips between valid and invalid', () => {
    expect(isWebhookStatusChange({ previous: 'valid', next: 'invalid' })).toBe(true);
    expect(isWebhookStatusChange({ previous: 'invalid', next: 'valid' })).toBe(true);
  });

  it('fires when a connection is disabled', () => {
    expect(isWebhookStatusChange({ previous: 'valid', next: 'disabled' })).toBe(true);
    expect(isWebhookStatusChange({ previous: 'invalid', next: 'disabled' })).toBe(true);
  });

  it('ignores unchanged statuses and transitions through pending checks', () => {
    expect(isWebhookStatusChange({ previous: 'valid', next: 'valid' })).toBe(false);
    expect(isWebhookStatusChange({ previous: 'pending', next: 'valid' })).toBe(false);
    expect(isWebhookStatusChange({ previous: 'disabled', next: 'pending' })).toBe(false);
  });
});
