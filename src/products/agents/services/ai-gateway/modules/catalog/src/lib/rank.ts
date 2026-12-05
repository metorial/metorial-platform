import { db } from '@mtsrc/ai-gateway-db';
import { computeDefaultRanks } from './defaultRank';

let updateChunk = 50;

export let syncDefaultRanks = async () => {
  let models = await db.model.findMany({
    where: { removedAt: null },
    select: {
      oid: true,
      slug: true,
      familySlug: true,
      kind: true,
      status: true,
      releaseDate: true,
      capabilities: true,
      defaultRank: true,
      lab: { select: { slug: true } }
    }
  });

  let ranks = computeDefaultRanks(models);
  let changed = models.filter(model => ranks.get(model.slug) !== model.defaultRank);

  for (let i = 0; i < changed.length; i += updateChunk) {
    await Promise.all(
      changed.slice(i, i + updateChunk).map(model =>
        db.model.update({
          where: { oid: model.oid },
          data: { defaultRank: ranks.get(model.slug)! }
        })
      )
    );
  }

  return changed.length;
};
