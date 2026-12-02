import { normalizeRestoredMessages, type PlaygroundMessage } from './messages';
import { defaultPlaygroundParams, type PlaygroundParams } from './request';

let storageVersion = 1;

export type PlaygroundPaneState = {
  model: string | null;
  params: PlaygroundParams;
  messages: PlaygroundMessage[];
};

export type PlaygroundBoxId = 'model' | 'systemPrompt' | 'parameters';

let playgroundBoxIds: PlaygroundBoxId[] = ['model', 'systemPrompt', 'parameters'];

export type PlaygroundState = {
  compare: boolean;
  activePane: number;
  systemPrompt: string;
  collapsed: PlaygroundBoxId[];
  panes: PlaygroundPaneState[];
};

export let createPaneState = (model: string | null = null): PlaygroundPaneState => ({
  model,
  params: { ...defaultPlaygroundParams },
  messages: []
});

export let createPlaygroundState = (): PlaygroundState => ({
  compare: false,
  activePane: 0,
  systemPrompt: '',
  collapsed: [],
  panes: [createPaneState(), createPaneState()]
});

export let playgroundStorageKey = (instanceId: string) => `aig-playground:${instanceId}`;

let isObject = (value: unknown): value is Record<string, any> =>
  !!value && typeof value == 'object' && !Array.isArray(value);

let parsePane = (value: unknown): PlaygroundPaneState => {
  if (!isObject(value)) return createPaneState();

  return {
    model: typeof value.model == 'string' ? value.model : null,
    params: { ...defaultPlaygroundParams, ...(isObject(value.params) ? value.params : {}) },
    messages: Array.isArray(value.messages)
      ? normalizeRestoredMessages(
          value.messages.filter(
            (message: unknown): message is PlaygroundMessage =>
              isObject(message) &&
              typeof message.id == 'string' &&
              (message.role == 'user' || message.role == 'assistant')
          )
        )
      : []
  };
};

export let parsePlaygroundState = (raw: string | null): PlaygroundState | null => {
  if (!raw) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isObject(value) || value.version !== storageVersion) return null;

  let base = createPlaygroundState();
  let panes = Array.isArray(value.panes) ? value.panes.map(parsePane) : [];

  return {
    compare: value.compare === true,
    activePane: value.activePane === 1 ? 1 : 0,
    systemPrompt: typeof value.systemPrompt == 'string' ? value.systemPrompt : '',
    collapsed: Array.isArray(value.collapsed)
      ? playgroundBoxIds.filter(id => value.collapsed.includes(id))
      : [],
    panes: [panes[0] ?? base.panes[0], panes[1] ?? base.panes[1]]
  };
};

export let stripImages = (state: PlaygroundState): PlaygroundState => ({
  ...state,
  panes: state.panes.map(pane => ({
    ...pane,
    messages: pane.messages.map(message =>
      message.role == 'user' ? { ...message, images: [] } : message
    )
  }))
});

export let serializePlaygroundState = (state: PlaygroundState) =>
  JSON.stringify({ version: storageVersion, ...state });

export let loadPlaygroundState = (instanceId: string) => {
  try {
    return parsePlaygroundState(
      window.sessionStorage.getItem(playgroundStorageKey(instanceId))
    );
  } catch {
    return null;
  }
};

export let savePlaygroundState = (instanceId: string, state: PlaygroundState) => {
  let key = playgroundStorageKey(instanceId);

  try {
    window.sessionStorage.setItem(key, serializePlaygroundState(state));
  } catch {
    // Attached images can exceed the storage quota; keep the conversation without them.
    try {
      window.sessionStorage.setItem(key, serializePlaygroundState(stripImages(state)));
    } catch {}
  }
};
