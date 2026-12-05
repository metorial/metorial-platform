import { v } from '@lowerdeck/validation';

export let idList = v.optional(
  v.array(v.string({ modifiers: [v.minLength(1)] }), { modifiers: [v.maxLength(200)] })
);
