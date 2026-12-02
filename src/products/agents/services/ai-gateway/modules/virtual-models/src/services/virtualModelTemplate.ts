import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { defaultDecisionModel, type GatewayPrincipal } from '@mtsrc/ai-gateway-spec';
import { allVirtualModelTemplates } from '../definitions/templates';
import { resolveDecisionBackend } from '../lib/decisionBackend';
import { invalidDefinition } from '../lib/definition';
import type { VirtualModelTemplate } from '../lib/definitions/template';
import { instancePrincipal } from '../lib/principal';
import {
  resolveSuggestedModel,
  resolveTemplateSuggestions,
  type ResolvedSuggestion
} from '../lib/suggestions';
import {
  unavailableWarnings,
  virtualModelService,
  type VirtualModelScope,
  type VirtualModelWithRelations
} from './virtualModel';

let platformDecisionUsable = async (principal: GatewayPrincipal) =>
  await resolveDecisionBackend({
    instanceId: principal.instance.id,
    config: { model: defaultDecisionModel },
    requiredFeatures: principal.instance.settings.zdrRequired ? ['zdr'] : [],
    billingRestriction: principal.project.billingRestriction
  })
    .then(() => true)
    .catch(() => false);

class VirtualModelTemplateServiceImpl {
  async listTemplates(d: { scope: VirtualModelScope }) {
    let principal = await instancePrincipal({ scope: d.scope });
    let decisionUsable = await platformDecisionUsable(principal);

    return await Promise.all(
      allVirtualModelTemplates.map(async template => ({
        template,
        suggestions: await resolveTemplateSuggestions({ principal, template }),
        decision: template.usesDecisionModel
          ? { model: defaultDecisionModel, available: decisionUsable }
          : null
      }))
    );
  }

  // Parameters left out use the template's suggestion for the instance. A suggestion the instance
  // cannot route to yet is used anyway and reported as a warning.
  async createFromTemplate(d: {
    scope: VirtualModelScope;
    input: {
      templateSlug: string;
      name: string;
      slug?: string;
      description?: string | null;
      parameters?: Record<string, string>;
      decisionConnectionId?: string;
    };
  }) {
    let { definition, warnings, template } = await this.buildDefinition(d);
    let created = await virtualModelService.createVirtualModel({
      scope: d.scope,
      input: {
        slug: d.input.slug,
        name: d.input.name,
        description: d.input.description ?? template.description,
        definition
      }
    });

    return { ...created, warnings: [...warnings, ...created.warnings] };
  }

  async applyTemplate(d: {
    scope: VirtualModelScope;
    virtualModel: VirtualModelWithRelations;
    input: { templateSlug: string; starterVersionId: string };
  }) {
    let { definition, warnings } = await this.buildDefinition(d);
    let updated = await virtualModelService.updateVirtualModel({
      scope: d.scope,
      virtualModel: d.virtualModel,
      starterVersionId: d.input.starterVersionId,
      input: { definition }
    });

    return { ...updated, warnings: [...warnings, ...updated.warnings] };
  }

  private async buildDefinition(d: {
    scope: VirtualModelScope;
    input: {
      templateSlug: string;
      parameters?: Record<string, string>;
      decisionConnectionId?: string;
    };
  }) {
    let template = this.getTemplate(d.input.templateSlug);
    let given = d.input.parameters ?? {};

    let unknown = Object.keys(given).filter(
      key => !template.parameters.some(parameter => parameter.key == key)
    );
    if (unknown.length) {
      throw invalidDefinition(
        `The template has no parameter ${unknown.join(', ')}. Its parameters are ${template.parameters.map(parameter => parameter.key).join(', ')}.`
      );
    }

    let missing = template.parameters.filter(parameter => !given[parameter.key]?.trim());
    let principal = missing.length ? await instancePrincipal({ scope: d.scope }) : null;
    let suggestions: Record<string, ResolvedSuggestion> = Object.fromEntries(
      await Promise.all(
        missing.map(
          async parameter =>
            [
              parameter.key,
              await resolveSuggestedModel({ principal: principal!, parameter })
            ] as const
        )
      )
    );

    let definition = template.build({
      ...Object.fromEntries(
        Object.entries(suggestions).map(([key, suggestion]) => [key, suggestion.model])
      ),
      ...Object.fromEntries(
        Object.entries(given)
          .filter(([, model]) => model.trim())
          .map(([key, model]) => [key, model.trim()])
      )
    });
    if (definition.decision && d.input.decisionConnectionId) {
      definition.decision.connectionId = d.input.decisionConnectionId;
    }

    return { template, definition, warnings: unavailableWarnings(suggestions) };
  }

  private getTemplate(slug: string): VirtualModelTemplate {
    let template = allVirtualModelTemplates.find(template => template.slug == slug);
    if (!template) throw new ServiceError(notFoundError('virtual_model_template'));

    return template;
  }
}

export let virtualModelTemplateService = Service.create(
  'virtualModelTemplateService',
  () => new VirtualModelTemplateServiceImpl()
).build();
