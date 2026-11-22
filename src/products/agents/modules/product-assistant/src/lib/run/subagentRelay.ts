import type { AgentEvent, SubagentEventFn, SubagentPathEntry } from '../open-harness';

export type SubagentEventSink = {
  pipeSubagent: (path: SubagentPathEntry[], event: AgentEvent) => void;
};

export let createSubagentRelay = () => {
  let sink: SubagentEventSink | null = null;
  let buffered: Array<[SubagentPathEntry[], AgentEvent]> = [];

  let emit: SubagentEventFn = (path, event) => {
    if (sink) sink.pipeSubagent(path, event);
    else buffered.push([path, event]);
  };

  let attach = (next: SubagentEventSink) => {
    sink = next;
    for (let [path, event] of buffered.splice(0)) next.pipeSubagent(path, event);
  };

  return { emit, attach };
};

export type SubagentRelay = ReturnType<typeof createSubagentRelay>;
