import { v, type ValidationTypeValue } from '@lowerdeck/validation';

export let sourceKinds = ['audit_logs', 'agent_tracking', 'ai_gateway'] as const;

export type SourceKind = (typeof sourceKinds)[number];

export let signals = ['log', 'span', 'metric'] as const;

export type Signal = (typeof signals)[number];

export let maxRecordsPerPush = 1000;

export let maxRecordBytes = 1_000_000;

export let exportRecordSchema = v.object({
  id: v.string({ modifiers: [v.minLength(1), v.maxLength(200)] }),
  type: v.string({ modifiers: [v.minLength(1), v.maxLength(200)] }),
  signal: v.enumOf(signals),
  timestamp: v.string({ modifiers: [v.minLength(1)] }),
  message: v.string(),
  organizationId: v.string(),
  projectId: v.optional(v.string()),
  instanceId: v.optional(v.string()),
  sourceKey: v.string({ modifiers: [v.minLength(1), v.maxLength(200)] }),
  attributes: v.record(v.any())
});

export type ExportRecordInput = ValidationTypeValue<typeof exportRecordSchema>;

export type ExportRecord = ExportRecordInput & { source: SourceKind };

let digitsOnly = /^\d+$/;

// Source keys are producer cursors: numeric oids compare numerically, anything else lexically.
export let compareSourceKeys = (a: string, b: string) => {
  if (digitsOnly.test(a) && digitsOnly.test(b)) {
    let left = BigInt(a);
    let right = BigInt(b);
    return left == right ? 0 : left < right ? -1 : 1;
  }

  return a == b ? 0 : a < b ? -1 : 1;
};
