import { v } from '@lowerdeck/validation';

let ref = v.string({ modifiers: [v.minLength(1)] });

export let rulesetOwnerInput = v.union([
  v.object({ scope: v.literal('instance') }),
  v.object({ scope: v.literal('token'), tokenId: ref }),
  v.object({ scope: v.literal('consumer'), consumerRef: ref }),
  v.object({ scope: v.literal('ruleset'), rulesetId: ref })
]);

export let rulesetSubjectInput = v.union([
  v.object({
    kind: v.literal('consumer_group'),
    groupRef: ref,
    groupName: v.optional(v.string({ modifiers: [v.maxLength(200)] }))
  }),
  v.object({ kind: v.literal('consumer'), consumerRef: ref }),
  v.object({ kind: v.literal('token'), tokenId: ref })
]);
