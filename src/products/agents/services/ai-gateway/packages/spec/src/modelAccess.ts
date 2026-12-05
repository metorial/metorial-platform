import { v, type ValidationTypeValue } from '@lowerdeck/validation';

export let modelAccessTargetKinds = [
  'lab',
  'family',
  'model',
  'provider',
  'virtual_model'
] as const;
export let modelAccessEffects = ['allow', 'block'] as const;
export let modelAccessDefaults = ['allow', 'block'] as const;

export let maxModelAccessRulesPerOwner = 5000;
export let maxModelAccessRulesPerBatch = 500;
export let maxModelAccessNoteLength = 200;
export let maxModelAccessSlugLength = 200;

export type ModelAccessTargetKind = (typeof modelAccessTargetKinds)[number];
export type ModelAccessEffect = (typeof modelAccessEffects)[number];
export type ModelAccessDefault = (typeof modelAccessDefaults)[number];

export let modelAccessTargetKindSchema = v.enumOf(modelAccessTargetKinds);

export let modelAccessEffectSchema = v.enumOf(modelAccessEffects);

export let modelAccessDefaultSchema = v.enumOf(modelAccessDefaults);

export let modelAccessNoteSchema = v.string({
  modifiers: [v.maxLength(maxModelAccessNoteLength)]
});

export let modelAccessTargetSchema = v.object({
  kind: modelAccessTargetKindSchema,
  slug: v.string({ modifiers: [v.minLength(1), v.maxLength(maxModelAccessSlugLength)] })
});

export type ModelAccessTarget = ValidationTypeValue<typeof modelAccessTargetSchema>;

export let modelAccessRuleInputSchema = v.object({
  target: modelAccessTargetSchema,
  effect: modelAccessEffectSchema,
  enforced: v.optional(v.boolean()),
  note: v.optional(v.nullable(modelAccessNoteSchema))
});

export type ModelAccessRuleInput = ValidationTypeValue<typeof modelAccessRuleInputSchema>;
