import { slugify } from '@lowerdeck/slugify';
import { virtualModelLimits } from '@mtsrc/ai-gateway-spec';

let suffixRoom = 6;

export let slugFromName = (name: string) =>
  slugify(name)
    .slice(0, virtualModelLimits.slugLength - suffixRoom)
    .replace(/-+$/, '') || 'virtual-model';

export let firstFreeSlug = (base: string, taken: Set<string>) => {
  if (!taken.has(base)) return base;

  for (let suffix = 2; ; suffix++) {
    let slug = `${base}-${suffix}`;
    if (!taken.has(slug)) return slug;
  }
};
