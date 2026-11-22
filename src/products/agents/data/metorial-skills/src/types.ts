export type SkillSurface = 'member' | 'consumer';

export type ToolEffect = 'read' | 'write' | 'destructive';

export interface BundledSkill {
  name: string;
  description: string;
  files: Record<string, string>;
}

export interface VendoredSkill extends BundledSkill {
  source: 'upstream' | 'local';
}

export interface ReferencedToolKey {
  skill: string;
  key: string;
  effect?: ToolEffect;
}
