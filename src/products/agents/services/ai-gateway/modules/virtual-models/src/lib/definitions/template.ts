import type { VirtualModelDefinition } from '@mtsrc/ai-gateway-spec';

let slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
let parameterPattern = /^[a-z][a-z0-9_]*$/;
let modelSlugPattern = /^[a-z0-9-]+\/[a-z0-9._-]+$/;

// `suggestedModels` is an ordered preference list; the first one an instance can route to is used.
export type TemplateParameter = {
  key: string;
  name: string;
  description: string;
  suggestedModels: string[];
};

export type VirtualModelTemplate = {
  slug: string;
  name: string;
  description: string;
  parameters: TemplateParameter[];
  usesDecisionModel: boolean;
  build: (models: Record<string, string>) => VirtualModelDefinition;
};

export let virtualModelTemplate = (template: VirtualModelTemplate): VirtualModelTemplate => {
  if (!slugPattern.test(template.slug)) {
    throw new Error(
      `Virtual model template slug "${template.slug}" must be lowercase kebab-case.`
    );
  }

  for (let parameter of template.parameters) {
    if (!parameterPattern.test(parameter.key)) {
      throw new Error(
        `Template "${template.slug}" parameter "${parameter.key}" must be snake_case.`
      );
    }

    if (!parameter.suggestedModels.length) {
      throw new Error(
        `Template "${template.slug}" parameter "${parameter.key}" needs at least one suggested model.`
      );
    }

    let invalid = parameter.suggestedModels.find(model => !modelSlugPattern.test(model));
    if (invalid) {
      throw new Error(
        `Template "${template.slug}" parameter "${parameter.key}" suggests "${invalid}", which is not a catalog model slug.`
      );
    }
  }

  let placeholders = Object.fromEntries(
    template.parameters.map(parameter => [parameter.key, `<${parameter.key}>`])
  );
  if (!!template.build(placeholders).decision != template.usesDecisionModel) {
    throw new Error(
      `Template "${template.slug}" usesDecisionModel does not match its definition.`
    );
  }

  return template;
};
