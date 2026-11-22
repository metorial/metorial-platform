import { introspectType, v } from '@lowerdeck/validation';
import { describe, expect, it } from 'vitest';
import { buildOperationInputSchema, introspectedTypeToJsonSchema } from './schema';

describe('introspectedTypeToJsonSchema', () => {
  it('converts scalars, enums, literals and dates', () => {
    let schema = introspectedTypeToJsonSchema(
      introspectType(
        v.object({
          name: v.string({ description: 'The name' }),
          count: v.optional(v.number()),
          active: v.boolean(),
          kind: v.enumOf(['a', 'b']),
          fixed: v.literal('x'),
          at: v.date()
        })
      )
    );

    expect(schema).toEqual({
      type: 'object',
      properties: {
        name: { type: 'string', description: 'The name' },
        count: { type: 'number' },
        active: { type: 'boolean' },
        kind: { type: 'string', enum: ['a', 'b'] },
        fixed: { const: 'x' },
        at: { type: 'string', format: 'date-time' }
      },
      required: ['name', 'active', 'kind', 'fixed', 'at']
    });
  });

  it('converts arrays, records, unions and nullable values', () => {
    let schema = introspectedTypeToJsonSchema(
      introspectType(
        v.object({
          tags: v.array(v.string()),
          meta: v.record(v.number()),
          id: v.union([v.string(), v.array(v.string())]),
          note: v.nullable(v.string())
        })
      )
    );

    expect(schema.properties).toEqual({
      tags: { type: 'array', items: { type: 'string' } },
      meta: { type: 'object', additionalProperties: { type: 'number' } },
      id: { anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
      note: { anyOf: [{ type: 'string' }, { type: 'null' }] }
    });
  });

  it('merges nested intersections of objects', () => {
    let schema = introspectedTypeToJsonSchema(
      introspectType(
        v.intersection([v.object({ a: v.string() }), v.object({ b: v.optional(v.string()) })])
      )
    );

    expect(schema).toEqual({
      type: 'object',
      properties: { a: { type: 'string' }, b: { type: 'string' } },
      required: ['a']
    });
  });

  it('falls back to an open schema for unknown types', () => {
    expect(introspectedTypeToJsonSchema(introspectType(v.any()))).toEqual({});
  });
});

describe('buildOperationInputSchema', () => {
  it('combines path params, query fields and body fields', () => {
    let { inputSchema, queryFields, bodyFields } = buildOperationInputSchema({
      pathParams: ['thingId'],
      query: introspectType(
        v.intersection([
          v.object({ limit: v.optional(v.number()) }),
          v.object({ search: v.optional(v.string()) })
        ])
      ),
      body: introspectType(v.object({ name: v.string() }))
    });

    expect(inputSchema.required).toEqual(['thingId', 'name']);
    expect(Object.keys(inputSchema.properties!)).toEqual([
      'thingId',
      'limit',
      'search',
      'name'
    ]);
    expect(inputSchema.additionalProperties).toBe(false);
    expect(queryFields).toEqual(['limit', 'search']);
    expect(bodyFields).toEqual(['name']);
  });

  it('never lets a body or query field shadow a path param', () => {
    let { inputSchema, bodyFields } = buildOperationInputSchema({
      pathParams: ['id'],
      body: introspectType(v.object({ id: v.number(), name: v.string() }))
    });

    expect(inputSchema.properties!.id).toEqual({
      type: 'string',
      description: 'Path parameter: id'
    });
    expect(bodyFields).toEqual(['name']);
  });

  it('merges top-level unions without requiring any variant-specific field', () => {
    let { inputSchema } = buildOperationInputSchema({
      pathParams: [],
      body: introspectType(v.union([v.object({ a: v.string() }), v.object({ b: v.string() })]))
    });

    expect(Object.keys(inputSchema.properties!)).toEqual(['a', 'b']);
    expect(inputSchema.required).toBeUndefined();
  });
});
