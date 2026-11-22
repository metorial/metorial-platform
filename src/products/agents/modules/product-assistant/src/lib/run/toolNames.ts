export let assistantToolNames = {
  askUser: 'askUser',
  updateTodos: 'updateTodos',
  handoffToAssistant: 'handoffToAssistant',
  task: 'task',
  webSearch: 'webSearch',
  getWebContent: 'getWebContent'
} as const;

export let fileExploreToolNames = ['readFile', 'listFiles', 'grep'];

export let fileWriteToolNames = ['writeFile', 'editFile', 'deleteFile'];

export let webToolNames: string[] = [
  assistantToolNames.webSearch,
  assistantToolNames.getWebContent
];
