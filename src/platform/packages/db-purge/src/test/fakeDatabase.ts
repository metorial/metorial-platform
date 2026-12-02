import type { PurgeGraph, PurgeGraphModel, PurgeGraphRelation } from '../graph';

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

// A tiny in-memory stand-in for a Prisma client, enough to run purge plans against: it evaluates
// the where shapes the planner emits (scalars, `in`, `not`, AND/OR/NOT, `{ relation: { is } }`)
// and enforces the schema's referential actions (Cascade, SetNull, Restrict) on delete.
export let createFakeDatabase = (graph: PurgeGraph, seed: Record<string, Row[]>) => {
  let tables: Record<string, Row[]> = Object.fromEntries(
    Object.values(graph).map(model => [model.name, [...(seed[model.name] ?? [])]])
  );

  let related = (relation: PurgeGraphRelation, row: Row) => {
    if (relation.fields.some(field => row[field] === null || row[field] === undefined)) {
      return null;
    }
    return (
      tables[relation.target]!.find(target =>
        relation.references.every((ref, i) => target[ref] === row[relation.fields[i]!])
      ) ?? null
    );
  };

  let matchesScalar = (value: unknown, condition: unknown): boolean => {
    if (condition === null) return value === null || value === undefined;
    if (typeof condition === 'object' && !Array.isArray(condition)) {
      let c = condition as Record<string, unknown>;
      if ('in' in c) return (c.in as unknown[]).includes(value);
      if ('not' in c) return !matchesScalar(value, c.not);
      throw new Error(`fake db: unsupported scalar filter ${JSON.stringify(Object.keys(c))}`);
    }
    return value === condition;
  };

  let matches = (model: PurgeGraphModel, row: Row, where: Where): boolean =>
    Object.entries(where).every(([key, condition]) => {
      if (key === 'AND') return (condition as Where[]).every(w => matches(model, row, w));
      if (key === 'OR') return (condition as Where[]).some(w => matches(model, row, w));
      if (key === 'NOT') {
        let list = Array.isArray(condition) ? condition : [condition];
        return !list.some(w => matches(model, row, w as Where));
      }

      let relation = model.relations.find(r => r.field === key);
      if (relation) {
        let target = related(relation, row);
        if (condition === null) return target === null;
        let is = (condition as { is?: Where | null }).is;
        if (is === null) return target === null;
        if (!is) throw new Error(`fake db: unsupported relation filter on ${key}`);
        return target !== null && matches(graph[relation.target]!, target, is);
      }

      return matchesScalar(row[key], condition);
    });

  let removeRows = (model: PurgeGraphModel, doomed: Row[]) => {
    for (let dependent of Object.values(graph)) {
      for (let relation of dependent.relations) {
        if (relation.target !== model.name) continue;

        let pointing = tables[dependent.name]!.filter(row => {
          let target = related(relation, row);
          return target !== null && doomed.includes(target);
        });
        let outsideDoomed = pointing.filter(
          row => !(dependent === model && doomed.includes(row))
        );
        if (!outsideDoomed.length) continue;

        let onDelete = relation.onDelete ?? (relation.optional ? 'SetNull' : 'Restrict');
        if (onDelete === 'Cascade') {
          removeRows(dependent, outsideDoomed);
        } else if (onDelete === 'SetNull') {
          for (let row of outsideDoomed) for (let field of relation.fields) row[field] = null;
        } else {
          throw new Error(
            `fake db: foreign key violation, ${dependent.name}.${relation.field} references ${model.name}`
          );
        }
      }
    }

    tables[model.name] = tables[model.name]!.filter(row => !doomed.includes(row));
  };

  let project = (row: Row, select?: Record<string, boolean>) =>
    select ? Object.fromEntries(Object.keys(select).map(key => [key, row[key]])) : { ...row };

  let client = Object.fromEntries(
    Object.values(graph).map(model => [
      model.delegate,
      {
        findMany: async (args: {
          where?: Where;
          select?: Record<string, boolean>;
          skip?: number;
          take?: number;
        }) => {
          let rows = tables[model.name]!.filter(row => matches(model, row, args.where ?? {}));
          let start = args.skip ?? 0;
          let end = args.take === undefined ? undefined : start + args.take;
          return rows.slice(start, end).map(row => project(row, args.select));
        },
        deleteMany: async (args: { where: Where }) => {
          let doomed = tables[model.name]!.filter(row => matches(model, row, args.where));
          removeRows(model, doomed);
          return { count: doomed.length };
        },
        updateMany: async (args: { where: Where; data: Row }) => {
          let rows = tables[model.name]!.filter(row => matches(model, row, args.where));
          for (let row of rows) Object.assign(row, args.data);
          return { count: rows.length };
        }
      }
    ])
  );

  let oids = (name: string) => tables[name]!.map(row => row.oid);

  return { client, tables, oids };
};
