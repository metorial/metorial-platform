export interface PurgeGraphRelation {
  field: string;
  target: string;
  fields: string[];
  references: string[];
  optional: boolean;
  onDelete: string | null;
}

export interface PurgeGraphModel {
  name: string;
  delegate: string;
  idFields: string[];
  scalars: { name: string; optional: boolean }[];
  relations: PurgeGraphRelation[];
}

export type PurgeGraph = Record<string, PurgeGraphModel>;

let SCALAR_TYPES = new Set([
  'String',
  'Boolean',
  'Int',
  'BigInt',
  'Float',
  'Decimal',
  'DateTime',
  'Json',
  'Bytes'
]);

let lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

let parseList = (s: string | undefined) =>
  s
    ? s
        .split(',')
        .map(part => part.trim())
        .filter(Boolean)
    : [];

let collectBlocks = (source: string, keyword: string) => {
  let blocks: { name: string; body: string }[] = [];
  let regex = new RegExp(`^${keyword}\\s+(\\w+)\\s*\\{([\\s\\S]*?)^\\}`, 'gm');
  for (let match of source.matchAll(regex)) {
    blocks.push({ name: match[1]!, body: match[2]! });
  }
  return blocks;
};

export let parsePrismaSchema = (sources: string[]): PurgeGraph => {
  let source = sources.join('\n');

  let enums = new Set(collectBlocks(source, 'enum').map(block => block.name));
  let compositeTypes = new Set(collectBlocks(source, 'type').map(block => block.name));
  let models = collectBlocks(source, 'model').filter(
    model => !/^\s*@@ignore\b/m.test(model.body)
  );
  let modelNames = new Set(models.map(model => model.name));

  let graph: PurgeGraph = {};

  for (let model of models) {
    let scalars: PurgeGraphModel['scalars'] = [];
    let relations: PurgeGraphRelation[] = [];
    let idFields: string[] = [];

    for (let rawLine of model.body.split('\n')) {
      let line = rawLine.replace(/\/\/.*$/, '').trim();
      if (!line) continue;

      let compositeId = line.match(/^@@id\(\s*\[([^\]]*)\]/);
      if (compositeId) {
        idFields = parseList(compositeId[1]);
        continue;
      }
      if (line.startsWith('@@')) continue;

      let fieldMatch = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?(.*)$/);
      if (!fieldMatch) continue;

      let [, name, type, isList, isOptional, attributes] = fieldMatch;
      if (/(^|\s)@id\b/.test(attributes!)) idFields = [name!];

      if (SCALAR_TYPES.has(type!) || enums.has(type!) || compositeTypes.has(type!)) {
        if (!isList) scalars.push({ name: name!, optional: Boolean(isOptional) });
        continue;
      }

      if (!modelNames.has(type!) || isList) continue;

      let relation = attributes!.match(/@relation\(([^)]*(?:\([^)]*\)[^)]*)*)\)/);
      if (!relation) continue;

      let fields = parseList(relation[1]!.match(/fields:\s*\[([^\]]*)\]/)?.[1]);
      if (!fields.length) continue;

      relations.push({
        field: name!,
        target: type!,
        fields,
        references: parseList(relation[1]!.match(/references:\s*\[([^\]]*)\]/)?.[1]),
        optional: Boolean(isOptional),
        onDelete: relation[1]!.match(/onDelete:\s*(\w+)/)?.[1] ?? null
      });
    }

    graph[model.name] = {
      name: model.name,
      delegate: lowerFirst(model.name),
      idFields,
      scalars,
      relations
    };
  }

  return graph;
};
