import type { LogDrainStatus } from '@mtsrc/ai-gateway-spec';

export type UserDrainStatus = 'active' | 'paused';

export type ReportedDrainStatus = 'active' | 'paused_by_error';

// Resuming also clears a pause the drain service set after errors.
export let userStatusTransition = (requested: UserDrainStatus): LogDrainStatus =>
  requested == 'paused' ? 'paused_by_user' : 'active';

// The drain service cannot override a pause by the user; it only moves between delivering and
// paused after errors.
export let reportedStatusTransition = (d: {
  current: LogDrainStatus;
  reported: ReportedDrainStatus;
}): LogDrainStatus | null => (d.current == 'paused_by_user' ? null : d.reported);

export let pausesByError = (d: { current: LogDrainStatus; next: LogDrainStatus }) =>
  d.current != 'paused_by_error' && d.next == 'paused_by_error';
