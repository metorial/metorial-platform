import { describe, expect, it } from 'vitest';
import { datasets, fieldNames, resolveField } from '../src/catalog';
import { compileFilter } from '../src/lib/compile';
import { exportSortOf, rowsPipeline } from '../src/lib/rows';
import { assertScoped, scan, ScopeViolationError } from '../src/lib/scope';
import {
  aggregatePipeline,
  bind,
  catalog,
  lookupsOf,
  now,
  open,
  scope
} from './compileHarness';

let bindErrors = (query: Record<string, unknown>, privacy = open) => {
  try {
    bind(query, privacy);
    return [];
  } catch (error) {
    return (error as { errors: { code: string; pointer: string }[] }).errors;
  }
};

describe('scoping', () => {
  it('starts every grouped pipeline with the tenant match, for every dimension of every dataset', () => {
    let checked = 0;

    for (let dataset of Object.values(datasets)) {
      let measure = Object.keys(dataset.metrics)[0]!;

      for (let name of fieldNames(dataset, catalog)) {
        let field = resolveField(dataset, name, catalog)!;
        if (!field.dimension) continue;

        let allocations = dataset.kinds?.kind == 'embedded' ? ['full', 'split'] : ['full'];
        for (let allocation of allocations) {
          let query = bind({
            dataset: dataset.name,
            dimensions: [name],
            measures: [measure],
            allocation
          });
          let pipeline = aggregatePipeline(query);

          expect(
            () => assertScoped(pipeline, dataset, scope),
            `${dataset.name} ${name}`
          ).not.toThrow();
          checked++;
        }
      }
    }

    expect(checked).toBeGreaterThan(50);
  });

  it('starts every rows pipeline with the tenant match, including export paging', () => {
    for (let dataset of Object.values(datasets).filter(dataset => dataset.rows)) {
      let query = bind({ dataset: dataset.name, mode: 'rows' });
      let predicate = compileFilter(query.where, lookupsOf(query));
      let sort = exportSortOf(query);

      expect(() =>
        assertScoped(rowsPipeline({ query, scope, predicate }), dataset, scope)
      ).not.toThrow();

      let exportPage = rowsPipeline({
        query,
        scope,
        predicate,
        sort,
        limit: 5000,
        cursor: { value: now, id: 'x' }
      });
      expect(() => assertScoped(exportPage, dataset, scope)).not.toThrow();
      expect(exportPage[1]).toEqual({ $sort: { [dataset.timeField]: 1, _id: 1 } });
      expect(exportPage[2]).toEqual({ $limit: 5001 });
    }
  });

  it('rejects pipelines that drop or widen the scope', () => {
    let dataset = datasets.usage;
    let range = { from: new Date('2026-11-01'), to: now };
    let match = scan({ dataset, scope, range })[0]!.$match as Record<string, unknown>;

    expect(() => assertScoped([{ $group: { _id: null } }], dataset, scope)).toThrow(
      ScopeViolationError
    );
    expect(() =>
      assertScoped([{ $match: { ...match, organizationId: 'org_b' } }], dataset, scope)
    ).toThrow(ScopeViolationError);
    expect(() =>
      assertScoped(
        [{ $match: { ...match, instanceId: { $in: ['in_1', 'in_2'] } } }],
        dataset,
        scope
      )
    ).toThrow(ScopeViolationError);
    expect(() =>
      scan({
        dataset: datasets.sources,
        scope: { organizationId: 'org_a', projectIds: ['p'] },
        range
      })
    ).toThrow(ScopeViolationError);
  });
});

describe('split allocation', () => {
  // Fields defined in one $addFields can't be read in the same stage, so a weight sum that refers
  // to the unwound field silently becomes 0 and splits nothing.
  it('builds weight sums from the entries, not from the field defined beside them', () => {
    for (let dimension of ['team', 'repo']) {
      let pipeline = aggregatePipeline(
        bind({
          dataset: 'usage',
          dimensions: [dimension],
          measures: ['cost.usd'],
          allocation: 'split'
        })
      );
      let addFields = pipeline.find(stage => '$addFields' in stage)!.$addFields as Record<
        string,
        unknown
      >;
      let [unwound, sum] = Object.keys(addFields);

      expect(sum, dimension).toBeDefined();
      expect(JSON.stringify(addFields[sum!])).not.toContain(`"$${unwound}`);
    }
  });
});

describe('bind', () => {
  it('reports errors with JSON pointers', () => {
    let errors = bindErrors({
      dataset: 'usage',
      dimensions: ['nope'],
      measures: ['cost.usd', 'nope.metric']
    });

    expect(errors.length).toBeGreaterThanOrEqual(2);
    for (let error of errors) expect(error.pointer).toMatch(/^\//);
    expect(errors.map(error => error.pointer)).toContain('/dimensions/0');
  });

  it('rejects rows mode and personal fields when an organization hides individuals', () => {
    let hidden = { hideIndividuals: true, minGroupUsers: 5 };
    let codes = (query: Record<string, unknown>) =>
      bindErrors(query, hidden).map(error => error.code);

    expect(codes({ dataset: 'sessions', mode: 'rows' })).toContain('personal_rows');
    expect(
      codes({ dataset: 'usage', dimensions: ['user'], measures: ['cost.usd'] })
    ).toContain('personal_field');
    expect(codes({ dataset: 'usage', dimensions: ['team'], measures: ['cost.usd'] })).toEqual(
      []
    );
  });

  it.each(['usage', 'sessions'])(
    'treats the branch of %s as personal while an organization hides individuals',
    dataset => {
      let hidden = { hideIndividuals: true, minGroupUsers: 5 };
      let filtered = {
        dataset,
        measures: [dataset == 'usage' ? 'cost.usd' : 'sessions'],
        where: { field: 'branch', op: 'in', value: ['ivan/mt-365'] }
      };

      expect(bindErrors(filtered, hidden).map(error => error.code)).toContain(
        'personal_field'
      );
      expect(bindErrors(filtered)).toEqual([]);
    }
  );

  it('treats the pull request of usage as personal while an organization hides individuals', () => {
    let hidden = { hideIndividuals: true, minGroupUsers: 5 };
    let grouped = { dataset: 'usage', dimensions: ['pull_request'], measures: ['cost.usd'] };

    expect(bindErrors(grouped, hidden).map(error => error.code)).toContain('personal_field');
    expect(bindErrors(grouped)).toEqual([]);
  });

  it('rejects rows mode on aggregate-only datasets', () => {
    expect(bindErrors({ dataset: 'usage', mode: 'rows' }).length).toBeGreaterThan(0);
  });

  it.each([
    ['usage', 'branch', 'branch'],
    ['usage', 'ticket', 'ticketRefs'],
    ['usage', 'pull_request', 'pullRequestKeys'],
    ['sessions', 'branch', 'context.branch'],
    ['sessions', 'ticket', 'context.ticketRefs'],
    ['sessions', 'pull_request', 'summary.pullRequestRefs.key'],
    ['sessions', 'metorial.provider', 'summary.metorial.providerIds'],
    ['sessions', 'metorial.tool', 'summary.metorial.toolKeys']
  ])('groups %s by %s', (dataset, dimension, path) => {
    let pipeline = aggregatePipeline(
      bind({ dataset, dimensions: [dimension], measures: ['cost.usd'] })
    );

    expect(JSON.stringify(pipeline)).toContain(`"$${path}"`);
  });

  it.each([
    ['metorial.provider', 'metorial.providerId'],
    ['metorial.tool', 'metorial.toolKey'],
    ['metorial.deployment', 'metorial.deploymentId'],
    ['metorial.integration', 'metorial.integrationId'],
    ['metorial.server', 'metorial.magicMcpServerId']
  ])('groups and filters tool calls by %s, stored on the call', (dimension, path) => {
    let field = resolveField(datasets.tool_calls, dimension, catalog)!;
    expect(field).toMatchObject({
      source: { kind: 'stored', path },
      dimension: true,
      filter: true,
      sensitivity: 'normal'
    });

    let pipeline = JSON.stringify(
      aggregatePipeline(
        bind({
          dataset: 'tool_calls',
          dimensions: [dimension],
          measures: ['tool_calls'],
          where: { field: dimension, op: 'in', value: ['pro_1'] }
        })
      )
    );

    expect(pipeline).toContain(`"$${path}"`);
    expect(pipeline).toContain(`"${path}"`);
  });

  it('keeps the Metorial fields usable while an organization hides individuals', () => {
    let hidden = { hideIndividuals: true, minGroupUsers: 5 };

    expect(
      bindErrors(
        { dataset: 'tool_calls', dimensions: ['metorial.provider'], measures: ['tool_calls'] },
        hidden
      )
    ).toEqual([]);
    expect(
      bindErrors(
        { dataset: 'sessions', dimensions: ['metorial.provider'], measures: ['sessions'] },
        hidden
      )
    ).toEqual([]);
  });

  it('counts branch and ticket as high-cardinality dimensions', () => {
    expect(
      bindErrors({
        dataset: 'usage',
        dimensions: ['branch', 'ticket', 'repo', 'user'],
        measures: ['cost.usd']
      }).map(error => error.code)
    ).toContain('too_many_high_cardinality');
  });
});
