import { v } from '@lowerdeck/validation';
import { declareOrganizationConfig } from './config';

export let globalNavigationConfig = declareOrganizationConfig({
  identifier: 'navigation.global',
  name: 'Global navigation',
  ownership: 'user',
  schema: v.object({
    order: v.array(v.string()),
    pinned: v.record(v.boolean()),
    defaults: v.optional(v.string())
  }),
  default: { order: [], pinned: {} }
});
