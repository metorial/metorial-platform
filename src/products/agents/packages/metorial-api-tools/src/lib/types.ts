import type { JSONSchema7 } from 'ai';

export type AgentApiSurface = 'member' | 'consumer';
export type AgentApiEffect = 'read' | 'write' | 'destructive';
export type AgentApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface AgentApiOperation {
  key: string;
  group: string;
  title: string;
  description: string;
  method: AgentApiMethod;
  path: string;
  pathParams: string[];
  inputSchema: JSONSchema7;
  effect: AgentApiEffect;
  dashboardOnly: boolean;
  queryFields: string[];
  bodyFields: string[];
}

export interface AgentApiGroup {
  group: string;
  description: string;
  operationCount: number;
}

export interface AgentApiCatalog {
  surface: AgentApiSurface;
  apiVersion: string;
  operations: AgentApiOperation[];
  byKey: Map<string, AgentApiOperation>;
  groups: AgentApiGroup[];
}

export type AgentApiCallResult =
  | { ok: true; status: number; body: unknown }
  | {
      ok: false;
      status: number;
      error: { code?: string; message: string; [k: string]: unknown };
    };

export interface AgentApiClient {
  call(op: AgentApiOperation, input: Record<string, unknown>): Promise<AgentApiCallResult>;
}
