export let actorFileMaxBytes = 256 * 1024;
export let actorAreaMaxBytes = 2 * 1024 * 1024;
export let actorAreaMaxFiles = 500;
export let actorFileMaxPathLength = 256;
export let actorFileMaxSegmentLength = 128;

export let actorFileAreas = ['workspace', 'memories'] as const;
export type ActorFileArea = (typeof actorFileAreas)[number];

export let memoryIndexPath = '/MEMORY.md';
