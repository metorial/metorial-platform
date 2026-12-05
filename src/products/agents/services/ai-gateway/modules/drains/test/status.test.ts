import { describe, expect, it } from 'vitest';
import {
  pausesByError,
  reportedStatusTransition,
  userStatusTransition
} from '../src/lib/status';

describe('drain status transitions', () => {
  it('maps user requests to statuses, resuming from any pause', () => {
    expect(userStatusTransition('paused')).toBe('paused_by_user');
    expect(userStatusTransition('active')).toBe('active');
  });

  it('never lets the drain service override a pause by the user', () => {
    expect(
      reportedStatusTransition({ current: 'paused_by_user', reported: 'active' })
    ).toBeNull();
    expect(
      reportedStatusTransition({ current: 'paused_by_user', reported: 'paused_by_error' })
    ).toBeNull();
  });

  it('lets the drain service move between delivering and paused after errors', () => {
    expect(reportedStatusTransition({ current: 'active', reported: 'paused_by_error' })).toBe(
      'paused_by_error'
    );
    expect(reportedStatusTransition({ current: 'paused_by_error', reported: 'active' })).toBe(
      'active'
    );
  });

  it('only counts the first move into paused_by_error as a pause', () => {
    expect(pausesByError({ current: 'active', next: 'paused_by_error' })).toBe(true);
    expect(pausesByError({ current: 'paused_by_error', next: 'paused_by_error' })).toBe(false);
    expect(pausesByError({ current: 'paused_by_error', next: 'active' })).toBe(false);
  });
});
