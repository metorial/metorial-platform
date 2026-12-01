export let maxZdrCheckModels = 30;

export type ZdrVirtualModel = {
  id: string;
  slug: string;
  name: string;
  currentVersion: { targetModels: string[] } | null;
};

export type ZdrAffectedModel = {
  model: string;
  virtualModels: { id: string; slug: string; name: string }[];
};

export let getZdrTargetModels = (
  virtualModels: ZdrVirtualModel[],
  max = maxZdrCheckModels
) => {
  let models = [
    ...new Set(virtualModels.flatMap(vm => vm.currentVersion?.targetModels ?? []))
  ].sort();

  return { models: models.slice(0, max), truncated: models.length > max };
};

export let getZdrAffectedModels = (
  virtualModels: ZdrVirtualModel[],
  checks: { model: string; routable: boolean }[]
): ZdrAffectedModel[] =>
  checks
    .filter(check => !check.routable)
    .map(check => ({
      model: check.model,
      virtualModels: virtualModels
        .filter(vm => vm.currentVersion?.targetModels.includes(check.model))
        .map(({ id, slug, name }) => ({ id, slug, name }))
    }))
    .filter(item => item.virtualModels.length > 0);
