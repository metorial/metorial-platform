import {
  conflictError,
  notFoundError,
  preconditionFailedError,
  ServiceError
} from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  withTransaction,
  type Instance,
  type Organization,
  type Prisma
} from '@mtsrc/ai-gateway-db';
import { Events } from '@mtsrc/ai-gateway-events';
import { routeService } from '@mtsrc/ai-gateway-module-routing';
import {
  decisionModels,
  hasFeatures,
  resolveInstanceSettings,
  virtualModelLimits,
  virtualModelSlugPattern,
  type VirtualModelDefinition
} from '@mtsrc/ai-gateway-spec';
import { compileDefinition, ruleIssues } from '../lib/cel';
import { findCustomerDecisionConnection } from '../lib/decisionBackend';
import {
  definitionTargets,
  invalidDefinition,
  parseDefinition,
  semanticIssues,
  shapeIssues,
  type DefinitionIssue
} from '../lib/definition';
import { virtualModelSlugTakenError } from '../lib/errors';
import { forgetInstanceVirtualModels } from '../lib/lookup';
import { instancePrincipal } from '../lib/principal';
import { firstFreeSlug, slugFromName } from '../lib/slug';
import { canRoute, resolveSuggestedModel, type ResolvedSuggestion } from '../lib/suggestions';
import { virtualModelTemplates } from '../definitions/templates';

export type VirtualModelScope = { organization: Organization; instance: Instance };

export type VirtualModelWarning = {
  code: 'slug_shadows_model' | 'model_unavailable';
  message: string;
  parameter?: string;
  model?: string;
};

export let virtualModelInclude = {
  currentVersion: true,
  instance: true
} as const;

export type VirtualModelWithRelations = Prisma.VirtualModelGetPayload<{
  include: typeof virtualModelInclude;
}>;

let scopeWhere = (scope: VirtualModelScope): Prisma.VirtualModelWhereInput => ({
  organizationOid: scope.organization.oid,
  instanceOid: scope.instance.oid
});

let normalizeSlug = (slug: string) => slug.trim().toLowerCase();

export let unavailableWarnings = (
  suggestions: Record<string, ResolvedSuggestion>
): VirtualModelWarning[] =>
  Object.entries(suggestions)
    .filter(([, suggestion]) => !suggestion.available)
    .map(([parameter, suggestion]) => ({
      code: 'model_unavailable' as const,
      message: `${suggestion.model} is not available in this instance yet. Connect a provider for it or pick another model.`,
      parameter,
      model: suggestion.model
    }));

class VirtualModelServiceImpl {
  // Without a slug one is derived from the name, with `-2`, `-3`, ... if it is taken. Without a
  // definition the virtual model starts on the standard model of the complexity-tiers template.
  async createVirtualModel(d: {
    scope: VirtualModelScope;
    input: { slug?: string; name: string; description?: string | null; definition?: unknown };
  }) {
    let requestedSlug = d.input.slug === undefined ? undefined : normalizeSlug(d.input.slug);
    if (requestedSlug !== undefined) {
      this.assertSlugFormat(requestedSlug);
      await this.assertSlugAvailable({ scope: d.scope, slug: requestedSlug });
    }

    let baseSlug = requestedSlug ?? slugFromName(d.input.name);
    let defaulted =
      d.input.definition === undefined ? await this.defaultDefinition(d.scope) : undefined;

    let validated = await this.validateDefinition({
      scope: d.scope,
      definition: defaulted?.definition ?? d.input.definition,
      slug: baseSlug
    });

    let virtualModel = await withTransaction(async tdb => {
      let slug =
        requestedSlug ??
        firstFreeSlug(
          baseSlug,
          new Set(
            (
              await tdb.virtualModel.findMany({
                where: {
                  ...scopeWhere(d.scope),
                  archivedAt: null,
                  slug: { startsWith: baseSlug }
                },
                select: { slug: true }
              })
            ).map(virtualModel => virtualModel.slug)
          )
        );

      let created = await tdb.virtualModel.create({
        data: {
          ...getId('virtualModel'),
          slug,
          name: d.input.name,
          description: d.input.description,
          organizationOid: d.scope.organization.oid,
          instanceOid: d.scope.instance.oid
        }
      });

      let version = await tdb.virtualModelVersion.create({
        data: {
          ...getId('virtualModelVersion'),
          number: 1,
          definition: validated.definition,
          targetModelSlugs: validated.targetModelSlugs,
          virtualModelOid: created.oid
        }
      });

      return await tdb.virtualModel.update({
        where: { oid: created.oid },
        data: { currentVersionOid: version.oid },
        include: virtualModelInclude
      });
    });

    await this.fireChanged(virtualModel, 'upserted');

    return {
      virtualModel,
      warnings: [...(defaulted?.warnings ?? []), ...validated.warnings]
    };
  }

  async getVirtualModelById(d: {
    scope: VirtualModelScope;
    virtualModelId: string;
    includeArchived?: boolean;
  }) {
    let virtualModel = await db.virtualModel.findFirst({
      where: {
        ...scopeWhere(d.scope),
        OR: [{ id: d.virtualModelId }, { slug: normalizeSlug(d.virtualModelId) }],
        archivedAt: d.includeArchived ? undefined : null
      },
      include: virtualModelInclude
    });
    if (!virtualModel) throw new ServiceError(notFoundError('virtual_model'));

    return virtualModel;
  }

  async listVirtualModels(d: { scope: VirtualModelScope; ids?: string[] }) {
    let where: Prisma.VirtualModelWhereInput = {
      ...scopeWhere(d.scope),
      archivedAt: null,
      id: d.ids?.length ? { in: d.ids } : undefined
    };

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.virtualModel.findMany({ ...opts, where, include: virtualModelInclude })
      )
    );
  }

  async updateVirtualModel(d: {
    scope: VirtualModelScope;
    virtualModel: VirtualModelWithRelations;
    input: { name?: string; description?: string | null; definition?: unknown };
    starterVersionId?: string;
  }) {
    this.assertActive(d.virtualModel);

    let validated =
      d.input.definition === undefined
        ? null
        : await this.validateDefinition({
            scope: d.scope,
            definition: d.input.definition,
            slug: d.virtualModel.slug
          });

    let virtualModel = await withTransaction(async () => {
      let version = validated
        ? await this.createVersion({
            virtualModel: d.virtualModel,
            starterVersionId: d.starterVersionId,
            ...validated
          })
        : undefined;

      return await db.virtualModel.update({
        where: { oid: d.virtualModel.oid },
        data: {
          name: d.input.name,
          description: d.input.description,
          currentVersionOid: version?.oid
        },
        include: virtualModelInclude
      });
    });

    await this.fireChanged(virtualModel, 'upserted');

    return { virtualModel, warnings: validated?.warnings ?? [] };
  }

  async listVersions(d: { virtualModel: VirtualModelWithRelations; ids?: string[] }) {
    let where: Prisma.VirtualModelVersionWhereInput = {
      virtualModelOid: d.virtualModel.oid,
      id: d.ids?.length ? { in: d.ids } : undefined
    };

    return Paginator.create(({ prisma }) =>
      prisma(async opts => await db.virtualModelVersion.findMany({ ...opts, where }))
    );
  }

  async getVersion(d: { virtualModel: VirtualModelWithRelations; versionId: string }) {
    let version = await db.virtualModelVersion.findFirst({
      where: { virtualModelOid: d.virtualModel.oid, id: d.versionId }
    });
    if (!version) throw new ServiceError(notFoundError('virtual_model_version'));

    return version;
  }

  async rollbackVirtualModel(d: {
    scope: VirtualModelScope;
    virtualModel: VirtualModelWithRelations;
    versionId: string;
  }) {
    this.assertActive(d.virtualModel);

    let version = await this.getVersion(d);
    if (version.oid == d.virtualModel.currentVersionOid) {
      return { virtualModel: d.virtualModel, warnings: [] };
    }

    let validated = await this.validateDefinition({
      scope: d.scope,
      definition: version.definition,
      slug: d.virtualModel.slug
    });

    let virtualModel = await db.virtualModel.update({
      where: { oid: d.virtualModel.oid },
      data: { currentVersionOid: version.oid },
      include: virtualModelInclude
    });

    await this.fireChanged(virtualModel, 'upserted');

    return { virtualModel, warnings: validated.warnings };
  }

  async archiveVirtualModel(d: { virtualModel: VirtualModelWithRelations }) {
    if (d.virtualModel.archivedAt) return d.virtualModel;

    let virtualModel = await db.virtualModel.update({
      where: { oid: d.virtualModel.oid },
      data: { archivedAt: new Date() },
      include: virtualModelInclude
    });

    await this.fireChanged(virtualModel, 'archived');

    return virtualModel;
  }

  async validateDefinition(d: {
    scope: VirtualModelScope;
    definition: unknown;
    slug?: string;
  }) {
    let definition = parseDefinition(d.definition);
    compileDefinition(definition);

    let targets = await this.checkTargets({ scope: d.scope, definition, slug: d.slug });
    let [targetIssue] = targets.issues;
    if (targetIssue) throw invalidDefinition(targetIssue.message);

    let decisionIssue = await this.checkDecision({ scope: d.scope, definition });
    if (decisionIssue) throw invalidDefinition(decisionIssue.message);

    return {
      definition,
      targetModelSlugs: targets.resolvedSlugs,
      warnings: await this.slugWarnings({ slug: d.slug })
    };
  }

  // Runs the checks of `validateDefinition` without stopping at the first problem, and also warns
  // about targets the instance can't route to yet. Nothing is saved and no model is called.
  async checkDefinition(d: { scope: VirtualModelScope; definition: unknown; slug?: string }) {
    let shape = shapeIssues(d.definition);
    if (!shape.definition) return { errors: shape.issues, warnings: [] };

    let definition = shape.definition;
    let slug = d.slug === undefined ? undefined : normalizeSlug(d.slug);

    let errors = semanticIssues(definition);
    if (!errors.some(issue => issue.path[0] == 'signals')) {
      errors.push(...ruleIssues(definition));
    }

    let targets = await this.checkTargets({ scope: d.scope, definition, slug });
    errors.push(...targets.issues);

    let decisionIssue = await this.checkDecision({ scope: d.scope, definition });
    if (decisionIssue) errors.push(decisionIssue);

    let principal = await instancePrincipal({ scope: d.scope });
    let routable = await Promise.all(
      targets.resolvedSlugs.map(async model => ({
        model,
        available: await canRoute({ principal, model })
      }))
    );

    let warnings: (VirtualModelWarning & { path?: (string | number)[] })[] = [
      ...(await this.slugWarnings({ slug })),
      ...routable
        .filter(target => !target.available)
        .map(target => ({
          code: 'model_unavailable' as const,
          message: `${target.model} is not available in this instance yet. Connect a provider for it or pick another model.`,
          model: target.model,
          path: targets.paths.get(target.model)
        }))
    ];

    return { errors, warnings };
  }

  private async checkTargets(d: {
    scope: VirtualModelScope;
    definition: VirtualModelDefinition;
    slug?: string;
  }) {
    let virtualSlugs = new Set(
      (
        await db.virtualModel.findMany({
          where: { ...scopeWhere(d.scope), archivedAt: null },
          select: { slug: true }
        })
      ).map(virtualModel => virtualModel.slug)
    );
    if (d.slug) virtualSlugs.add(d.slug);

    let occurrences = [
      ...d.definition.rules.flatMap((rule, ruleIndex) =>
        rule.models.map((target, index) => ({
          model: target.model,
          path: ['rules', ruleIndex, 'models', index, 'model']
        }))
      ),
      ...d.definition.default.models.map((target, index) => ({
        model: target.model,
        path: ['default', 'models', index, 'model']
      }))
    ];

    let resolutions = new Map<string, { slug: string } | { error: string }>(
      await Promise.all(
        definitionTargets(d.definition).map(async target => {
          if (virtualSlugs.has(normalizeSlug(target))) {
            return [
              target,
              {
                error: `"${target}" is a virtual model. Virtual models cannot route to other virtual models.`
              }
            ] as const;
          }

          let result = await routeService.resolveModel({ model: target }).catch(() => null);
          if (!result) {
            return [target, { error: `The model "${target}" does not exist.` }] as const;
          }

          return [target, { slug: result.model.slug }] as const;
        })
      )
    );

    let issues: DefinitionIssue[] = [];
    let paths = new Map<string, (string | number)[]>();
    for (let occurrence of occurrences) {
      let resolution = resolutions.get(occurrence.model)!;
      if ('error' in resolution) {
        issues.push({ path: occurrence.path, message: resolution.error });
      } else if (!paths.has(resolution.slug)) {
        paths.set(resolution.slug, occurrence.path);
      }
    }

    return { issues, resolvedSlugs: [...paths.keys()], paths };
  }

  private async checkDecision(d: {
    scope: VirtualModelScope;
    definition: VirtualModelDefinition;
  }): Promise<DefinitionIssue | null> {
    let config = d.definition.decision;
    if (!config) return null;

    let model = decisionModels[config.model];
    let zdrRequired = resolveInstanceSettings(d.scope.instance.settings).zdrRequired;

    if (!config.connectionId) {
      if (!zdrRequired) return null;

      return {
        path: ['decision'],
        message: `This instance requires zero data retention. Use your own ${model.name} connection with zero data retention enabled.`
      };
    }

    let issue = (message: string) => ({ path: ['decision', 'connectionId'], message });

    let connection = await findCustomerDecisionConnection({
      instanceId: d.scope.instance.id,
      connectionId: config.connectionId
    });
    if (!connection) return issue('The decision model connection does not exist.');
    if (connection.provider.slug != model.providerSlug) {
      return issue(
        `${model.name} needs a ${model.providerSlug} connection, but the connection is for ${connection.provider.slug}.`
      );
    }
    if (zdrRequired && !hasFeatures(connection.features, ['zdr'])) {
      return issue(
        'This instance requires zero data retention. Enable it on the decision model connection first.'
      );
    }

    return null;
  }

  private async slugWarnings(d: { slug?: string }): Promise<VirtualModelWarning[]> {
    if (!d.slug) return [];

    let shadowed = await routeService.resolveModel({ model: d.slug }).catch(() => null);
    if (!shadowed) return [];

    return [
      {
        code: 'slug_shadows_model',
        message: `"${d.slug}" also names the catalog model ${shadowed.model.slug}. Requests for "${d.slug}" in this instance use the virtual model.`,
        model: shadowed.model.slug
      }
    ];
  }

  private async createVersion(d: {
    virtualModel: VirtualModelWithRelations;
    definition: VirtualModelDefinition;
    targetModelSlugs: string[];
    starterVersionId?: string;
  }) {
    let [locked] = await db.$queryRaw<{ currentVersionOid: bigint | null }[]>`
      SELECT "currentVersionOid" FROM "VirtualModel"
      WHERE "oid" = ${d.virtualModel.oid} AND "archivedAt" IS NULL
      FOR UPDATE
    `;
    if (!locked) throw new ServiceError(notFoundError('virtual_model'));

    let latest = await db.virtualModelVersion.findFirst({
      where: { virtualModelOid: d.virtualModel.oid },
      orderBy: { number: 'desc' },
      select: { id: true, number: true, oid: true }
    });
    if (
      d.starterVersionId !== undefined &&
      (latest?.id !== d.starterVersionId ||
        latest.number !== 1 ||
        latest.oid !== locked.currentVersionOid)
    ) {
      throw new ServiceError(
        conflictError({
          message: 'A new version already exists for this virtual model.'
        })
      );
    }

    return await db.virtualModelVersion.create({
      data: {
        ...getId('virtualModelVersion'),
        number: (latest?.number ?? 0) + 1,
        definition: d.definition,
        targetModelSlugs: d.targetModelSlugs,
        virtualModelOid: d.virtualModel.oid
      }
    });
  }

  private async defaultDefinition(scope: VirtualModelScope) {
    let parameter = virtualModelTemplates.complexityTiers.parameters.find(
      parameter => parameter.key == 'standard'
    )!;
    let suggestion = await resolveSuggestedModel({
      principal: await instancePrincipal({ scope }),
      parameter
    });

    let definition: VirtualModelDefinition = {
      rules: [],
      default: { models: [{ model: suggestion.model }] }
    };

    return { definition, warnings: unavailableWarnings({ standard: suggestion }) };
  }

  private assertSlugFormat(slug: string) {
    if (
      !slug ||
      slug.length > virtualModelLimits.slugLength ||
      !virtualModelSlugPattern.test(slug)
    ) {
      throw invalidDefinition(
        'The slug must start with a letter or digit and contain only lowercase letters, digits, ".", "_" and "-".'
      );
    }
  }

  private async assertSlugAvailable(d: { scope: VirtualModelScope; slug: string }) {
    let existing = await db.virtualModel.findFirst({
      where: { ...scopeWhere(d.scope), slug: d.slug, archivedAt: null },
      select: { oid: true }
    });
    if (existing) throw new ServiceError(virtualModelSlugTakenError());
  }

  private assertActive(virtualModel: VirtualModelWithRelations) {
    if (virtualModel.archivedAt) {
      throw new ServiceError(
        preconditionFailedError({ message: 'An archived virtual model cannot be changed.' })
      );
    }
  }

  private async fireChanged(
    virtualModel: VirtualModelWithRelations,
    change: 'upserted' | 'archived'
  ) {
    await forgetInstanceVirtualModels(virtualModel.instance.id).catch(error =>
      console.warn('[ai-gateway] Could not clear virtual model cache', virtualModel.id, error)
    );

    await Events.fire('virtualModels.virtualModel.changed:after', {
      virtualModelId: virtualModel.id,
      instanceId: virtualModel.instance.id,
      change
    });
  }
}

export let virtualModelService = Service.create(
  'virtualModelService',
  () => new VirtualModelServiceImpl()
).build();
