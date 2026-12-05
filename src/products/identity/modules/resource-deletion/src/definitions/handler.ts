import type {
  Instance,
  Organization,
  Project,
  ResourceDeletion,
  ResourceDeletionResourceType,
  ResourceDeletionStepStage
} from '@metorial/db';

export type DeletionCursor = PrismaJson.ResourceDeletionStepCursor;

export interface DeletionHandlerContext {
  deletion: ResourceDeletion;
  organization: Organization;
  project: Project | null;
  instance: Instance | null;
  stage: ResourceDeletionStepStage;
  cursor: DeletionCursor | null;
}

export interface DeletionHandlerResult {
  hasMore: boolean;
  cursor?: DeletionCursor | null;
  deleted?: number;
  // An async delete in another service is still running; poll this step again later.
  waiting?: boolean;
}

export interface DeletionHandler {
  key: string;
  scopes: ResourceDeletionResourceType[];
  stages: ResourceDeletionStepStage[];
  after?: string[];
  // Runs after every other handler of the stage, e.g. turning the root rows into tombstones.
  runLast?: boolean;
  run: (ctx: DeletionHandlerContext) => Promise<DeletionHandlerResult>;
}

let handlers = new Map<string, DeletionHandler>();

export let defineDeletionHandler = (handler: DeletionHandler) => {
  if (handlers.has(handler.key)) {
    throw new Error(`Deletion handler ${handler.key} is already defined`);
  }
  handlers.set(handler.key, handler);
  return handler;
};

export let getDeletionHandler = (key: string) => handlers.get(key);

export let getOrderedDeletionHandlers = (d: {
  scope: ResourceDeletionResourceType;
  stage: ResourceDeletionStepStage;
}) => {
  let applicable = [...handlers.values()].filter(
    handler => handler.scopes.includes(d.scope) && handler.stages.includes(d.stage)
  );
  let keys = new Set(applicable.map(handler => handler.key));

  let ordered: DeletionHandler[] = [];
  let done = new Set<string>();
  let visiting = new Set<string>();

  let visit = (handler: DeletionHandler) => {
    if (done.has(handler.key)) return;
    if (visiting.has(handler.key)) {
      throw new Error(`Deletion handler ordering cycle at ${handler.key}`);
    }
    visiting.add(handler.key);
    for (let dependency of handler.after ?? []) {
      if (keys.has(dependency)) visit(handlers.get(dependency)!);
    }
    visiting.delete(handler.key);
    done.add(handler.key);
    ordered.push(handler);
  };

  for (let handler of applicable) visit(handler);
  return [...ordered.filter(h => !h.runLast), ...ordered.filter(h => h.runLast)];
};
