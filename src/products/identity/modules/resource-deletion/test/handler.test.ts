import { describe, expect, it } from 'vitest';
import { defineDeletionHandler, getOrderedDeletionHandlers } from '../src/definitions/handler';

let run = async () => ({ hasMore: false });

describe('getOrderedDeletionHandlers', () => {
  it('honours after, runLast, scope and stage', () => {
    defineDeletionHandler({
      key: 't.last',
      scopes: ['project'],
      stages: ['purge'],
      runLast: true,
      run
    });
    defineDeletionHandler({
      key: 't.b',
      scopes: ['project'],
      stages: ['purge'],
      after: ['t.a'],
      run
    });
    defineDeletionHandler({ key: 't.a', scopes: ['project'], stages: ['purge'], run });
    defineDeletionHandler({ key: 't.org', scopes: ['organization'], stages: ['purge'], run });
    defineDeletionHandler({ key: 't.fin', scopes: ['project'], stages: ['finalize'], run });

    let keys = getOrderedDeletionHandlers({ scope: 'project', stage: 'purge' }).map(
      h => h.key
    );
    expect(keys).toEqual(['t.a', 't.b', 't.last']);
  });

  it('rejects duplicate keys', () => {
    expect(() =>
      defineDeletionHandler({ key: 't.a', scopes: ['project'], stages: ['purge'], run })
    ).toThrow(/already defined/);
  });
});
