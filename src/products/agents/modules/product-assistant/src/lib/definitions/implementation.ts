import type { ValidationType } from '@lowerdeck/validation';
import type { AuditScope } from '@metorial/audit-scope';
import type {
  Instance,
  ProductAssistant,
  ProductAssistantConversation,
  ProductAssistantImplementation,
  ProductAssistantInstance,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, ID, retryOnUniqueViolation, Prisma } from '@metorial/db';
import type { AnyAccessTagSelector, ResourceAuthorization } from '@metorial/module-access';
import { Agent, type SubagentEventFn } from '../open-harness';
import type { Model } from './model';

export type AssistantStorePermission = 'content_read' | 'content_write';

export type AssistantAccess = {
  authorization: ResourceAuthorization;
  auditScope?: AuditScope;
  accessTags?: AnyAccessTagSelector;
  defaultPermissions?: AssistantStorePermission[];
  overridePermissions?: boolean;
};

export let implementationModelInclude = {
  provider: true
} satisfies Prisma.ProductAssistantModelInclude;

export type ImplementationModelWithProvider = Prisma.ProductAssistantModelGetPayload<{
  include: typeof implementationModelInclude;
}>;

type MaybePromise<T> = T | Promise<T>;

export type SubagentCapability = {
  name: string;
  description: string;
};

export type AgentCapabilities = {
  todos: boolean;
  questions: boolean;
  handoffTargets: string[];
  subagents: false | SubagentCapability;
};

export let defaultAgentCapabilities: AgentCapabilities = {
  todos: false,
  questions: false,
  handoffTargets: [],
  subagents: false
};

export type AgentRole = 'main' | 'subagent';

export type SubagentWiring = {
  templates: Agent[];
  onEvent: SubagentEventFn;
};

type ImplementationBase = {
  defaultModel: Promise<Model>;
  availableModels: Promise<Model>[];
  slug: string;
  name: string;
  capabilities?: Partial<AgentCapabilities>;
};

export type ImplementationHandleInputContext<Input> = {
  input: Input;
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  access?: AssistantAccess;
  assistant: ProductAssistant;
  assistantInstance: ProductAssistantInstance;
  assistantImplementation: ProductAssistantImplementation;
};

export type ImplementationHandleRequestInputContext<RequestInput, ConversationInput> = {
  requestInput: RequestInput;
  conversationInput: ConversationInput;
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  access?: AssistantAccess;
  assistant: ProductAssistant;
  assistantInstance: ProductAssistantInstance;
  assistantImplementation: ProductAssistantImplementation;
};

export type ImplementationGetAgentContext<Input, RequestInput = unknown> = {
  input: Input;
  requestInput: RequestInput | undefined;
  actor: ResourceActor | null;
  model: Model;
  conversation: ProductAssistantConversation;
  messageChainIds: string[];
  project: Project;
  instance: Instance;
  assistant: ProductAssistant;
  assistantInstance: ProductAssistantInstance;
  assistantImplementation: ProductAssistantImplementation;
  role: AgentRole;
  subagents?: SubagentWiring;
};

type ImplementationWithoutInput = ImplementationBase & {
  input?: undefined;
  handleInput?: undefined;
  requestInput?: undefined;
  handleRequestInput?: undefined;
  getAgent: (
    d: {
      input: undefined;
    } & Omit<ImplementationGetAgentContext<undefined>, 'input'>
  ) => Promise<Agent>;
};

type ImplementationWithInput<Input, HandledInput, RequestInput, HandledRequestInput> =
  ImplementationBase & {
    input: ValidationType<Input>;
    handleInput: (d: ImplementationHandleInputContext<Input>) => MaybePromise<HandledInput>;
    requestInput?: ValidationType<RequestInput>;
    handleRequestInput?: (
      d: ImplementationHandleRequestInputContext<RequestInput, HandledInput>
    ) => MaybePromise<HandledRequestInput>;
    getAgent: (
      d: ImplementationGetAgentContext<HandledInput, HandledRequestInput>
    ) => Promise<Agent>;
  };

export type ImplementationDefinition<
  Input = undefined,
  HandledInput = Input,
  RequestInput = undefined,
  HandledRequestInput = RequestInput
> =
  | ImplementationWithoutInput
  | ImplementationWithInput<Input, HandledInput, RequestInput, HandledRequestInput>;

type PersistedImplementationBase = Omit<
  ImplementationBase,
  'defaultModel' | 'availableModels' | 'capabilities'
> & {
  capabilities: AgentCapabilities;
  _persisted: ProductAssistantImplementation;
  persistedDefaultModel: ImplementationModelWithProvider | null;
  persistedAvailableModels: ImplementationModelWithProvider[];
  defaultModel: Model;
  availableModels: Model[];
};

export type ImplementationWithoutInputResult = PersistedImplementationBase &
  Omit<ImplementationWithoutInput, 'defaultModel' | 'availableModels' | 'capabilities'>;

export type ImplementationWithInputResult<
  Input,
  HandledInput,
  RequestInput = any,
  HandledRequestInput = any
> = PersistedImplementationBase &
  Omit<
    ImplementationWithInput<Input, HandledInput, RequestInput, HandledRequestInput>,
    'defaultModel' | 'availableModels' | 'capabilities'
  >;

export type Implementation =
  ImplementationWithoutInputResult | ImplementationWithInputResult<any, any, any, any>;

type ImplementationFactory = {
  (d: ImplementationWithoutInput): Promise<ImplementationWithoutInputResult>;
  <Input, HandledInput, RequestInput = undefined, HandledRequestInput = RequestInput>(
    d: ImplementationWithInput<Input, HandledInput, RequestInput, HandledRequestInput>
  ): Promise<
    ImplementationWithInputResult<Input, HandledInput, RequestInput, HandledRequestInput>
  >;
};

let buildImplementation = async (
  d: ImplementationDefinition<any, any, any, any>
): Promise<Implementation> => {
  let defaultModel = await d.defaultModel;
  let availableModels = Array.from(
    new Map(
      [defaultModel, ...(await Promise.all(d.availableModels))].map(m => [
        m._persisted.oid.toString(),
        m
      ])
    ).values()
  );

  let _persisted = await retryOnUniqueViolation(async () =>
    db.productAssistantImplementation.upsert({
      where: {
        slug: d.slug
      },
      update: {
        name: d.name
      },
      create: {
        id: await ID.generateId('productAssistantImplementation'),
        slug: d.slug,
        name: d.name
      }
    })
  );

  let persistedModels = await db.productAssistantModel.findMany({
    where: {
      oid: { in: availableModels.map(m => m._persisted.oid) }
    },
    include: implementationModelInclude
  });
  let persistedModelByOid = new Map(persistedModels.map(m => [m.oid.toString(), m]));

  return {
    _persisted,
    persistedDefaultModel:
      persistedModelByOid.get(defaultModel._persisted.oid.toString()) ?? null,
    persistedAvailableModels: availableModels
      .map(m => persistedModelByOid.get(m._persisted.oid.toString()))
      .filter((m): m is ImplementationModelWithProvider => !!m),
    ...d,
    capabilities: { ...defaultAgentCapabilities, ...d.capabilities },
    defaultModel,
    availableModels
  };
};

export let implementation = buildImplementation as ImplementationFactory;
