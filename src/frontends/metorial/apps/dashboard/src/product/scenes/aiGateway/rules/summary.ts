import type { GatewayRuleset, RulesetConfig } from './rulesetConfig';

export type RulesetSection = 'modelAccess' | 'guardrails' | 'limits' | 'caching' | 'data';

export let rulesetSectionLabels: Record<RulesetSection, string> = {
  modelAccess: 'Model Access',
  guardrails: 'Guardrails',
  limits: 'Limits',
  caching: 'Caching',
  data: 'Data Handling'
};

export let rulesetSections: RulesetSection[] = [
  'modelAccess',
  'guardrails',
  'limits',
  'caching',
  'data'
];

let plural = (count: number, noun: string) => `${count} ${noun}${count == 1 ? '' : 's'}`;

let guardrailChecks = (config: RulesetConfig) =>
  [config.guardrails?.pii, config.guardrails?.secrets, config.guardrails?.blockedTerms].filter(
    check => !!check
  );

export let setSections = (ruleset: GatewayRuleset): RulesetSection[] =>
  rulesetSections.filter(section => {
    if (section == 'modelAccess') {
      return (
        !!ruleset.modelAccess.modelDefault ||
        !!ruleset.modelAccess.providerDefault ||
        ruleset.modelAccess.ruleCount > 0
      );
    }
    if (section == 'guardrails') return guardrailChecks(ruleset.config).length > 0;
    if (section == 'limits') return ruleset.limitCount > 0;
    if (section == 'caching')
      return !!ruleset.config.responseCache || !!ruleset.config.promptCaching;

    return !!ruleset.config.data?.zdr || !!ruleset.config.data?.contentLogging;
  });

export let hasEnforcedRules = (config: RulesetConfig) =>
  guardrailChecks(config).some(check => check?.enforced) ||
  !!config.responseCache?.enforced ||
  !!config.promptCaching?.enforced ||
  !!config.data?.zdr?.enforced ||
  !!config.data?.contentLogging?.enforced;

export let describeSection = (ruleset: GatewayRuleset, section: RulesetSection) => {
  let { config } = ruleset;

  if (section == 'modelAccess') {
    let base =
      ruleset.modelAccess.modelDefault == 'block' ||
      ruleset.modelAccess.providerDefault == 'block'
        ? 'Only listed models'
        : 'All models';

    return ruleset.modelAccess.ruleCount
      ? `${base} · ${plural(ruleset.modelAccess.ruleCount, 'rule')}`
      : base;
  }

  if (section == 'guardrails') {
    let on = guardrailChecks(config).filter(check => check?.enabled).length;
    return on ? `${plural(on, 'check')} on` : 'Off';
  }

  if (section == 'limits')
    return ruleset.limitCount ? plural(ruleset.limitCount, 'limit') : 'None';

  if (section == 'caching') {
    let parts = [
      config.responseCache?.enabled ? 'Response cache' : null,
      config.promptCaching?.mode == 'auto' ? 'Prompt caching' : null
    ].filter(Boolean);

    return parts.length ? parts.join(' · ') : 'Off';
  }

  let parts = [
    config.data?.zdr?.required ? 'Zero data retention' : null,
    config.data?.contentLogging?.enabled ? 'Content logged' : 'Content not logged'
  ].filter(Boolean);

  return parts.join(' · ');
};

export let describeAssignments = (count: number) =>
  count ? `Assigned to ${plural(count, 'subject')}` : 'Not assigned';
