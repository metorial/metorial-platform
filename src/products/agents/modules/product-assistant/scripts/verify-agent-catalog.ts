import { runOffline } from '@lowerdeck/offline';

let knownSkillGaps = new Set([
  'metorial-setup:instance_get',
  'metorial-setup:instance_list',
  'metorial-providers:providers_listings_get',
  'metorial-providers:providers_listings_list',
  'metorial-portals:consumers_surfaces_list',
  'metorial-integrations:integrations_instances_create_template'
]);

await runOffline(
  async () => {
    let { getAgentApiCatalog, registerAgentApiVersions } = await import(
      '@metorial/metorial-api-tools'
    );
    let { getBundledSkills, getReferencedToolKeys } = await import('@metorial/agent-skills');
    registerAgentApiVersions(
      async () => (await import('@metorial/api-core/src/versions')).apiVersions
    );

    let failures: string[] = [];

    for (let surface of ['member', 'consumer'] as const) {
      let catalog = await getAgentApiCatalog(surface);
      let keys = new Set(catalog.operations.map(o => o.key));
      let onSurface = new Set(getBundledSkills(surface).map(skill => skill.name));

      console.log(`${surface}: ${catalog.operations.length} operations, ${catalog.groups.length} groups`);

      for (let ref of getReferencedToolKeys()) {
        let id = `${ref.skill}:${ref.key}`;
        if (!onSurface.has(ref.skill) || keys.has(ref.key) || knownSkillGaps.has(id)) continue;
        failures.push(`${surface}: skill references unknown tool ${id}`);
      }
    }

    if (failures.length) {
      console.error(failures.join('\n'));
      process.exitCode = 1;
    }
  },
  { knownBackgroundHosts: ['models.dev'] }
);
