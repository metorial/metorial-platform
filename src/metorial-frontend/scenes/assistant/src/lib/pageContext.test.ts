import { describe, expect, it } from 'vitest';
import { getAssistantPageContext, getPageResource } from './pageContext';

describe('assistant page context', () => {
  it.each([
    ['/o/org/proj/inst/skill/skill_1/settings', { type: 'skill', id: 'skill_1' }],
    ['/o/org/proj/inst/provider-issue/pi_1', { type: 'provider_issue', id: 'pi_1' }],
    [
      '/o/org/proj/inst/configurations/dep_1/network',
      { type: 'provider_deployment', id: 'dep_1' }
    ],
    ['/o/org/proj/inst/configurations/config/cfg_1', { type: 'provider_config', id: 'cfg_1' }],
    ['/o/org/proj/inst/configurations/configs', undefined],
    ['/o/org/proj/inst/skills', undefined],
    ['/o/org/proj/inst/skill', undefined],
    ['/o/org/proj/inst/assistant/conversation/conv_1', undefined]
  ])('detects the resource in %s', (path, expected) => {
    expect(getPageResource(path)).toEqual(expected);
  });

  it('builds the page block and omits an empty title', () => {
    expect(
      getAssistantPageContext({ pathname: '/o/org/proj/inst/skill/skill_1' }, '  Skill  ')
    ).toEqual({
      page: {
        path: '/o/org/proj/inst/skill/skill_1',
        title: 'Skill',
        resource: { type: 'skill', id: 'skill_1' }
      }
    });

    expect(getAssistantPageContext({ pathname: '/o/org/proj/inst/home' }, ' ')).toEqual({
      page: { path: '/o/org/proj/inst/home' }
    });
  });
});
