import type { JSONSchema7 } from 'ai';

type JSONSchema7Definition = JSONSchema7 | boolean;

export interface IntrospectedTypeLike {
  type: string;
  examples?: any[];
  items?: IntrospectedTypeLike[];
  properties?: Record<string, IntrospectedTypeLike>;
  description?: string;
  optional?: boolean;
  nullable?: boolean;
}

let isObjectLike = (t: IntrospectedTypeLike): boolean =>
  t.type == 'object' || (t.type == 'intersection' && (t.items ?? []).every(isObjectLike));

let withMeta = (schema: JSONSchema7, t: IntrospectedTypeLike): JSONSchema7 => {
  let out: JSONSchema7 = t.description ? { ...schema, description: t.description } : schema;
  return t.nullable ? { anyOf: [out, { type: 'null' }] } : out;
};

let mergeObjects = (
  schemas: JSONSchema7[],
  options: { keepRequired: boolean }
): JSONSchema7 => {
  let properties: Record<string, JSONSchema7Definition> = {};
  let required = new Set<string>();

  for (let schema of schemas) {
    Object.assign(properties, schema.properties ?? {});
    if (options.keepRequired) for (let key of schema.required ?? []) required.add(key);
  }

  let out: JSONSchema7 = { type: 'object', properties };
  if (required.size) out.required = Array.from(required);
  return out;
};

export let introspectedTypeToJsonSchema = (t: IntrospectedTypeLike): JSONSchema7 => {
  switch (t.type) {
    case 'string':
      return withMeta({ type: 'string' }, t);
    case 'number':
      return withMeta({ type: 'number' }, t);
    case 'bigint':
      return withMeta({ type: 'integer' }, t);
    case 'boolean':
      return withMeta({ type: 'boolean' }, t);
    case 'date':
      return withMeta({ type: 'string', format: 'date-time' }, t);
    case 'null':
      return { type: 'null' };
    case 'literal':
      return withMeta({ const: t.examples?.[0] }, t);
    case 'enum': {
      let values = (t.examples ?? []).filter((e): e is string | number | boolean =>
        ['string', 'number', 'boolean'].includes(typeof e)
      );
      let types = Array.from(new Set(values.map(value => typeof value)));
      return withMeta(
        types.length == 1 ? { type: types[0] as 'string', enum: values } : { enum: values },
        t
      );
    }
    case 'array': {
      let item = t.items?.[0];
      return withMeta(
        item
          ? { type: 'array', items: introspectedTypeToJsonSchema(item) }
          : { type: 'array' },
        t
      );
    }
    case 'record': {
      let item = t.items?.[0];
      return withMeta(
        {
          type: 'object',
          additionalProperties: item ? introspectedTypeToJsonSchema(item) : true
        },
        t
      );
    }
    case 'object': {
      let properties: Record<string, JSONSchema7Definition> = {};
      let required: string[] = [];

      for (let [key, value] of Object.entries(t.properties ?? {})) {
        properties[key] = introspectedTypeToJsonSchema(value);
        if (!value.optional) required.push(key);
      }

      let schema: JSONSchema7 = { type: 'object', properties };
      if (required.length) schema.required = required;
      return withMeta(schema, t);
    }
    case 'intersection': {
      let parts = (t.items ?? []).map(introspectedTypeToJsonSchema);
      if (isObjectLike(t)) return withMeta(mergeObjects(parts, { keepRequired: true }), t);
      return withMeta({ allOf: parts }, t);
    }
    case 'union': {
      let parts = (t.items ?? []).map(introspectedTypeToJsonSchema);
      return withMeta({ anyOf: parts }, t);
    }
    default:
      return withMeta({}, t);
  }
};

export let introspectedTypeToFields = (
  t: IntrospectedTypeLike | undefined
): { properties: Record<string, JSONSchema7Definition>; required: string[] } => {
  if (!t) return { properties: {}, required: [] };

  if (t.type == 'object') {
    let schema = introspectedTypeToJsonSchema({
      ...t,
      nullable: false,
      description: undefined
    });
    return {
      properties: (schema.properties ?? {}) as Record<string, JSONSchema7Definition>,
      required: schema.required ?? []
    };
  }

  if (t.type == 'intersection') {
    let parts = (t.items ?? []).map(item => introspectedTypeToFields(item));
    let properties: Record<string, JSONSchema7Definition> = {};
    let required = new Set<string>();
    for (let part of parts) {
      Object.assign(properties, part.properties);
      for (let key of part.required) required.add(key);
    }
    return { properties, required: Array.from(required) };
  }

  if (t.type == 'union') {
    let parts = (t.items ?? []).map(item => introspectedTypeToFields(item));
    let properties: Record<string, JSONSchema7Definition> = {};
    for (let part of parts) Object.assign(properties, part.properties);
    return { properties, required: [] };
  }

  return { properties: {}, required: [] };
};

export let buildOperationInputSchema = (d: {
  pathParams: string[];
  query?: IntrospectedTypeLike;
  body?: IntrospectedTypeLike;
}) => {
  let query = introspectedTypeToFields(d.query);
  let body = introspectedTypeToFields(d.body);

  let properties: Record<string, JSONSchema7Definition> = {};
  let required: string[] = [];

  for (let param of d.pathParams) {
    properties[param] = { type: 'string', description: `Path parameter: ${param}` };
    required.push(param);
  }

  let queryFields: string[] = [];
  let bodyFields: string[] = [];

  for (let [key, schema] of Object.entries(query.properties)) {
    if (d.pathParams.includes(key)) continue;
    properties[key] = schema;
    queryFields.push(key);
    if (query.required.includes(key)) required.push(key);
  }

  for (let [key, schema] of Object.entries(body.properties)) {
    if (d.pathParams.includes(key)) continue;
    properties[key] = schema;
    bodyFields.push(key);
    queryFields = queryFields.filter(field => field != key);
    if (body.required.includes(key) && !required.includes(key)) required.push(key);
  }

  let inputSchema: JSONSchema7 = { type: 'object', properties, additionalProperties: false };
  if (required.length) inputSchema.required = required;

  return { inputSchema, queryFields, bodyFields };
};
