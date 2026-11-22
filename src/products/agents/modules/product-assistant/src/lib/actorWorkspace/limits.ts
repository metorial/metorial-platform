export let areaFileMaxBytes = 256 * 1024;
export let actorAreaMaxBytes = 2 * 1024 * 1024;
export let actorAreaMaxFiles = 500;
export let areaFileMaxPathLength = 256;
export let areaFileMaxSegmentLength = 128;

export let conversationScratchMaxBytes = 1024 * 1024;
export let conversationScratchMaxFiles = 200;
export let projectWorkspaceMaxBytes = 4 * 1024 * 1024;
export let projectWorkspaceMaxFiles = 500;
export let projectMemoryMaxBytes = 2 * 1024 * 1024;
export let projectMemoryMaxFiles = 500;

export type ActorAreaLimits = {
  maxFileBytes: number;
  maxBytes: number;
  maxFiles: number;
};

export let personalMemoryLimits: ActorAreaLimits = {
  maxFileBytes: areaFileMaxBytes,
  maxBytes: actorAreaMaxBytes,
  maxFiles: actorAreaMaxFiles
};

export let conversationScratchLimits: ActorAreaLimits = {
  maxFileBytes: areaFileMaxBytes,
  maxBytes: conversationScratchMaxBytes,
  maxFiles: conversationScratchMaxFiles
};

export let projectWorkspaceLimits: ActorAreaLimits = {
  maxFileBytes: areaFileMaxBytes,
  maxBytes: projectWorkspaceMaxBytes,
  maxFiles: projectWorkspaceMaxFiles
};

export let projectMemoryLimits: ActorAreaLimits = {
  maxFileBytes: areaFileMaxBytes,
  maxBytes: projectMemoryMaxBytes,
  maxFiles: projectMemoryMaxFiles
};

export let memoryIndexPath = '/MEMORY.md';
