import { describe, expect, it } from 'vitest';
import { getZdrAffectedModels, getZdrTargetModels, type ZdrVirtualModel } from './zdrImpact';

let vm = (id: string, targetModels: string[] | null): ZdrVirtualModel => ({
  id,
  slug: id,
  name: id.toUpperCase(),
  currentVersion: targetModels ? { targetModels } : null
});

describe('zero data retention impact', () => {
  it('collects unique target models and caps them', () => {
    let vms = [vm('a', ['m2', 'm1']), vm('b', ['m1', 'm3']), vm('c', null)];

    expect(getZdrTargetModels(vms)).toEqual({ models: ['m1', 'm2', 'm3'], truncated: false });
    expect(getZdrTargetModels(vms, 2)).toEqual({ models: ['m1', 'm2'], truncated: true });
  });

  it('lists the virtual models behind each unroutable model', () => {
    let vms = [vm('a', ['m1', 'm2']), vm('b', ['m2'])];

    expect(
      getZdrAffectedModels(vms, [
        { model: 'm1', routable: true },
        { model: 'm2', routable: false },
        { model: 'm9', routable: false }
      ])
    ).toEqual([
      {
        model: 'm2',
        virtualModels: [
          { id: 'a', slug: 'a', name: 'A' },
          { id: 'b', slug: 'b', name: 'B' }
        ]
      }
    ]);
  });
});
