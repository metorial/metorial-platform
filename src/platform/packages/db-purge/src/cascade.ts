import type { PurgeGraph } from './graph';

type Delegate = { findFirst: (args: Record<string, unknown>) => Promise<unknown> };

// The purge plans leave final root rows in place until their dependents are processed.
// A remaining dependent outside the final deletion set must survive, even when its foreign
// key would let the database delete it automatically.
export let assertPurgeCascadeInScope = async (d: {
  client: unknown;
  graph: PurgeGraph;
  doomed: Record<string, bigint[] | undefined>;
}) => {
  for (let model of Object.values(d.graph)) {
    for (let relation of model.relations) {
      let targets = d.doomed[relation.target];
      if (!targets?.length || relation.onDelete !== 'Cascade') continue;
      if (relation.fields.length !== 1 || relation.references[0] !== 'oid') {
        throw new Error(
          `resource-deletion: cannot check cascade ${model.name}.${relation.field} into ${relation.target}`
        );
      }

      let own = d.doomed[model.name];
      let delegate = (d.client as Record<string, Delegate>)[model.delegate]!;
      let stray = await delegate.findFirst({
        where: {
          [relation.fields[0]!]: { in: targets },
          ...(own ? { oid: { notIn: own } } : {})
        },
        select: Object.fromEntries(model.idFields.map(field => [field, true]))
      });

      if (stray) {
        throw new Error(
          `resource-deletion: deleting ${relation.target} rows would cascade into ${model.name} rows (via ${model.name}.${relation.field}) that are outside the deletion`
        );
      }
    }
  }
};
