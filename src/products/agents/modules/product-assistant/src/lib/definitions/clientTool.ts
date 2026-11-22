import { tool } from 'ai';

export type ClientToolMetadata = {
  title: string;
  description?: string;
};

export let clientToolMetadataKey = Symbol.for('metorial.synthesis.clientTool');

export type ClientTool = {
  [clientToolMetadataKey]?: ClientToolMetadata;
};

export let clientTool = (d: {
  title: string;
  description?: string;
  inputSchema: any;
  outputSchema?: any;
}) => {
  let definition = tool({
    description: d.description,
    inputSchema: d.inputSchema
  }) as ClientTool;

  definition[clientToolMetadataKey] = {
    title: d.title,
    description: d.description
  };

  return definition;
};

export let getClientToolMetadata = (
  toolDefinition: unknown
): ClientToolMetadata | undefined => {
  if (!toolDefinition || typeof toolDefinition != 'object') return undefined;
  return (toolDefinition as ClientTool)[clientToolMetadataKey];
};
