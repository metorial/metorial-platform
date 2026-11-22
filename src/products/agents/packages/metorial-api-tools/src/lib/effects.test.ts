import { describe, expect, it } from 'vitest';
import {
  classifyEffect,
  dashboardReadOperations,
  destructiveOperations,
  readOnlyPostOperations
} from './effects';

describe('classifyEffect', () => {
  it('classifies by HTTP method', () => {
    expect(classifyEffect({ method: 'GET', sdkPath: 'things.list' })).toBe('read');
    expect(classifyEffect({ method: 'POST', sdkPath: 'things.create' })).toBe('write');
    expect(classifyEffect({ method: 'PUT', sdkPath: 'things.set' })).toBe('write');
    expect(classifyEffect({ method: 'PATCH', sdkPath: 'things.update' })).toBe('write');
    expect(classifyEffect({ method: 'DELETE', sdkPath: 'things.delete' })).toBe('destructive');
  });

  it('fails closed for unknown methods', () => {
    expect(classifyEffect({ method: 'OPTIONS', sdkPath: 'things.list' })).toBe('destructive');
    expect(classifyEffect({ method: 'TRACE', sdkPath: 'things.list' })).toBe('destructive');
    expect(classifyEffect({ method: '', sdkPath: 'things.list' })).toBe('destructive');
  });

  it('treats an unlisted POST as a write, never as a read', () => {
    expect(classifyEffect({ method: 'POST', sdkPath: 'brandNew.lookup' })).toBe('write');
  });

  it('only lets listed POST operations be reads', () => {
    for (let sdkPath of readOnlyPostOperations) {
      expect(classifyEffect({ method: 'POST', sdkPath })).toBe('read');
      expect(classifyEffect({ method: 'PATCH', sdkPath })).not.toBe('read');
      expect(classifyEffect({ method: 'DELETE', sdkPath })).toBe('destructive');
    }
  });

  it('marks listed and verb-matched operations as destructive', () => {
    for (let sdkPath of destructiveOperations) {
      expect(classifyEffect({ method: 'POST', sdkPath })).toBe('destructive');
    }
    expect(classifyEffect({ method: 'POST', sdkPath: 'widgets.rotate' })).toBe('destructive');
    expect(classifyEffect({ method: 'POST', sdkPath: 'widgets.keys.revoke' })).toBe(
      'destructive'
    );
  });

  it('keeps the override tables disjoint', () => {
    for (let sdkPath of readOnlyPostOperations) {
      expect(destructiveOperations.has(sdkPath)).toBe(false);
    }
  });

  it('never classifies a dashboard-only operation as read unless allowlisted', () => {
    expect(
      classifyEffect({ method: 'GET', sdkPath: 'dashboard.x.get', dashboardOnly: true })
    ).toBe('write');
    expect(
      classifyEffect({ method: 'PATCH', sdkPath: 'dashboard.x.update', dashboardOnly: true })
    ).toBe('destructive');
    expect(
      classifyEffect({ method: 'POST', sdkPath: 'scm.repos.preview', dashboardOnly: true })
    ).toBe('destructive');

    for (let sdkPath of dashboardReadOperations) {
      expect(classifyEffect({ method: 'GET', sdkPath, dashboardOnly: true })).toBe('read');
      expect(classifyEffect({ method: 'PATCH', sdkPath, dashboardOnly: true })).toBe(
        'destructive'
      );
    }
  });
});
