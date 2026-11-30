import type { PurgeGraph, PurgeGraphModel, PurgeGraphRelation } from './graph';

export type PurgeWhere = (rootOid: bigint) => Record<string, unknown>;

export interface PurgeModelRule {
  retain?: boolean;
  beforeDelete?: (rows: Record<string, unknown>[]) => Promise<void>;
}

export type PurgePlanStep =
  | { kind: 'delete'; model: string; delegate: string; idFields: string[]; where: PurgeWhere }
  | {
      kind: 'nullify';
      model: string;
      delegate: string;
      idFields: string[];
      fields: string[];
      where: PurgeWhere;
    };

export interface PurgePlan {
  rootModel: string;
  steps: PurgePlanStep[];
  retained: string[];
  rules: Record<string, PurgeModelRule>;
}

let isStrict = (relation: PurgeGraphRelation) => {
  let onDelete = relation.onDelete ?? (relation.optional ? 'SetNull' : 'Restrict');
  return onDelete === 'Restrict' || onDelete === 'NoAction';
};

let followsDeletion = (relation: PurgeGraphRelation) =>
  !relation.optional || relation.onDelete === 'Cascade';

let combineOr = (wheres: PurgeWhere[]): PurgeWhere =>
  wheres.length === 1 ? wheres[0]! : rootOid => ({ OR: wheres.map(where => where(rootOid)) });

// Builds the delete order for every row that belongs to one root record (an organization,
// project or instance). A model belongs to the root when it has one of the scope columns, or when
// it can't exist without a row that belongs to the root (a required or cascading relation). The
// root row itself is never deleted; callers turn it into a tombstone. Retained models keep their
// rows but are still traversed, so rows that depend on them are purged.
export let createPurgePlan = (d: {
  graph: PurgeGraph;
  rootModel: string;
  scopeFields: string[];
  rules?: Record<string, PurgeModelRule>;
}): PurgePlan => {
  let rules = d.rules ?? {};
  let models = Object.values(d.graph);
  let isRetained = (name: string) => Boolean(rules[name]?.retain);

  for (let name of Object.keys(rules)) {
    if (!d.graph[name]) throw new Error(`db-purge: rule for unknown model ${name}`);
  }

  let wheres = new Map<string, PurgeWhere>();
  wheres.set(d.rootModel, rootOid => ({ oid: rootOid }));

  let level = new Map<string, number>([[d.rootModel, 0]]);

  for (let model of models) {
    if (model.name === d.rootModel) continue;

    let direct = d.scopeFields.filter(field =>
      model.scalars.some(scalar => scalar.name === field && !scalar.optional)
    );
    if (direct.length) {
      let field = direct[0]!;
      wheres.set(model.name, rootOid => ({ [field]: rootOid }));
      level.set(model.name, 1);
    }
  }

  let optionalScoped = new Map<string, string[]>();
  for (let model of models) {
    if (wheres.has(model.name)) continue;
    let fields = d.scopeFields.filter(field =>
      model.scalars.some(scalar => scalar.name === field && scalar.optional)
    );
    if (fields.length) optionalScoped.set(model.name, fields);
  }

  let changed = true;
  let currentLevel = 1;
  while (changed) {
    changed = false;
    currentLevel++;

    for (let model of models) {
      if (wheres.has(model.name) || model.name === d.rootModel) continue;

      let candidates = model.relations.filter(
        relation =>
          relation.target !== model.name &&
          followsDeletion(relation) &&
          (level.get(relation.target) ?? Infinity) < currentLevel
      );

      let scoped = optionalScoped.get(model.name) ?? [];
      if (!candidates.length && !scoped.length) continue;
      if (!candidates.length && currentLevel > 2) continue;

      let required = candidates.filter(relation => !relation.optional);
      let paths = required.length
        ? [required.sort((a, b) => level.get(a.target)! - level.get(b.target)!)[0]!]
        : candidates;

      let pathWheres: PurgeWhere[] = paths.map(relation => {
        let targetWhere = wheres.get(relation.target)!;
        return rootOid => ({ [relation.field]: { is: targetWhere(rootOid) } });
      });

      if (!required.length) {
        for (let field of scoped) pathWheres.push(rootOid => ({ [field]: rootOid }));
      }

      wheres.set(model.name, combineOr(pathWheres));
      level.set(model.name, currentLevel);
      changed = true;
    }
  }

  let planned = new Set(
    [...wheres.keys()].filter(name => name !== d.rootModel && !isRetained(name))
  );

  for (let model of models) {
    if (!isRetained(model.name)) continue;
    for (let relation of model.relations) {
      if (planned.has(relation.target) && !relation.optional && isStrict(relation)) {
        throw new Error(
          `db-purge: retained ${model.name}.${relation.field} blocks deleting ${relation.target}`
        );
      }
    }
  }

  let order = topologicalOrder(d.graph, planned);

  let nullifySteps = new Map<string, PurgePlanStep[]>();
  let addNullify = (beforeModel: string, step: PurgePlanStep) => {
    nullifySteps.set(beforeModel, [...(nullifySteps.get(beforeModel) ?? []), step]);
  };

  for (let model of models) {
    for (let relation of model.relations) {
      if (!planned.has(relation.target) || !relation.optional || !isStrict(relation)) continue;
      let isSelf = relation.target === model.name;
      if (planned.has(model.name) && !isSelf) continue;

      let targetWhere = wheres.get(relation.target)!;
      addNullify(relation.target, {
        kind: 'nullify',
        model: model.name,
        delegate: model.delegate,
        idFields: model.idFields,
        fields: relation.fields,
        where: rootOid => ({ [relation.field]: { is: targetWhere(rootOid) } })
      });
    }
  }

  let steps: PurgePlanStep[] = [];
  for (let name of order) {
    let model = d.graph[name]!;
    steps.push(...(nullifySteps.get(name) ?? []));
    steps.push({
      kind: 'delete',
      model: name,
      delegate: model.delegate,
      idFields: model.idFields,
      where: wheres.get(name)!
    });
  }

  return {
    rootModel: d.rootModel,
    steps,
    retained: Object.keys(rules).filter(isRetained),
    rules
  };
};

let topologicalOrder = (graph: PurgeGraph, planned: Set<string>) => {
  let edges = new Map<string, { to: string; strict: boolean }[]>();
  let addEdge = (from: string, to: string, strict: boolean) => {
    edges.set(from, [...(edges.get(from) ?? []), { to, strict }]);
  };

  for (let name of planned) {
    let model: PurgeGraphModel = graph[name]!;
    for (let relation of model.relations) {
      if (relation.target === name || !planned.has(relation.target)) continue;
      addEdge(name, relation.target, isStrict(relation));
    }
  }

  let order: string[] = [];
  let remaining = new Set(planned);
  let dropSoft = false;

  while (remaining.size) {
    let blockedBy = new Map<string, number>();
    for (let name of remaining) blockedBy.set(name, 0);

    for (let name of remaining) {
      for (let edge of edges.get(name) ?? []) {
        if (!remaining.has(edge.to) || (dropSoft && !edge.strict)) continue;
        blockedBy.set(edge.to, blockedBy.get(edge.to)! + 1);
      }
    }

    let ready = [...remaining].filter(name => blockedBy.get(name) === 0).sort();
    if (!ready.length) {
      if (dropSoft) {
        throw new Error(
          `db-purge: cannot order deletes, cycle between ${[...remaining].sort().join(', ')}`
        );
      }
      dropSoft = true;
      continue;
    }

    for (let name of ready) {
      order.push(name);
      remaining.delete(name);
    }
    dropSoft = false;
  }

  return order;
};
