import { describe, expect, it, vi } from 'vitest';

let enabled = vi.hoisted(() => ({ value: true }));

vi.mock('../src/lib/client', () => ({ isTelemetryExportEnabled: () => enabled.value }));

import {
  assertUsesLegacyAuditLogStreams,
  assertUsesTelemetryExport,
  getTelemetryExportMode,
  usesTelemetryExport
} from '../src/lib/mode';

describe('telemetry export mode', () => {
  it('follows the organization while the service is configured', () => {
    enabled.value = true;

    expect(getTelemetryExportMode({ telemetryExportMode: 'telemetry_export' })).toBe(
      'telemetry_export'
    );
    expect(getTelemetryExportMode({ telemetryExportMode: 'legacy' })).toBe('legacy');
  });

  it('falls back to legacy for every organization without the service', () => {
    enabled.value = false;

    expect(getTelemetryExportMode({ telemetryExportMode: 'telemetry_export' })).toBe('legacy');
    expect(usesTelemetryExport({ telemetryExportMode: 'telemetry_export' })).toBe(false);
  });

  it('rejects legacy organizations with a telemetry_export_not_enabled conflict', () => {
    enabled.value = true;

    expect(() => assertUsesTelemetryExport({ telemetryExportMode: 'legacy' })).toThrow(
      expect.objectContaining({
        data: expect.objectContaining({ status: 409, code: 'telemetry_export_not_enabled' })
      })
    );
    expect(() =>
      assertUsesTelemetryExport({ telemetryExportMode: 'telemetry_export' })
    ).not.toThrow();
  });

  it('blocks legacy audit log stream writes once an organization uses data exports', () => {
    enabled.value = true;

    expect(() =>
      assertUsesLegacyAuditLogStreams({ telemetryExportMode: 'telemetry_export' })
    ).toThrow(
      expect.objectContaining({
        data: expect.objectContaining({ status: 409, code: 'audit_log_streams_replaced' })
      })
    );
    expect(() =>
      assertUsesLegacyAuditLogStreams({ telemetryExportMode: 'legacy' })
    ).not.toThrow();
  });

  it('keeps legacy audit log streams writable when the service is not configured', () => {
    enabled.value = false;

    expect(() =>
      assertUsesLegacyAuditLogStreams({ telemetryExportMode: 'telemetry_export' })
    ).not.toThrow();
  });
});
