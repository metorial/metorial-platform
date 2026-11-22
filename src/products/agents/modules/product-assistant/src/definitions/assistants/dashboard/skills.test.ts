import { getBundledSkills } from '@metorial/agent-skills';
import { describe, expect, it } from 'vitest';
import { reservedSkillsName } from '../../../lib/userSkills/limits';

describe('dashboard bundled skills', () => {
  it('never use the name reserved for user skills', () => {
    for (let surface of ['member', 'consumer'] as const) {
      let names = getBundledSkills(surface).map(skill => skill.name);
      expect(names).not.toContain(reservedSkillsName);
    }
  });
});
