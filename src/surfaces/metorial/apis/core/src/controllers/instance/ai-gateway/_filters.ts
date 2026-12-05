import { v } from '@lowerdeck/validation';

export let idFilter = (description: string, examples?: string[]) =>
  v.optional(v.union([v.string(), v.array(v.string())]), { description, examples });
