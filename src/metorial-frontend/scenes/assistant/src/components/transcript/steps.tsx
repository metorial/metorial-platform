import { theme } from '@metorial/ui';
import {
  RiCloseCircleFill,
  RiDeleteBinLine,
  RiEdit2Line,
  RiFileAddLine,
  RiFileEditLine,
  RiFileTextLine,
  RiFolderOpenLine,
  RiGlobalLine,
  RiCornerDownRightLine,
  RiLightbulbLine,
  RiLinksLine,
  RiListCheck3,
  RiPlugLine,
  RiReplyLine,
  RiRobot2Line,
  RiSave3Line,
  RiSearchLine,
  RiStopCircleLine,
  RiTerminalBoxLine,
  RiToolsLine
} from '@remixicon/react';
import React from 'react';
import styled, { css } from 'styled-components';
import { Chevron, Collapse, enterAnimation, monoFont, Shimmer, Spinner } from '../primitives';
import { useTranscriptContext } from './context';
import { useDisclosure } from './disclosure';
import {
  agentName,
  collapseContext,
  formatDuration,
  groupDefaultOpen,
  groupFailedCount,
  groupIcons,
  groupParallelAgents,
  groupRunningLabel,
  plural,
  splitPath,
  stepVerb,
  subagentCurrentLabel,
  summarize,
  writeDiff,
  writeStats,
  type DocumentOperation,
  type GroupIcon,
  type GroupSegment,
  type SkillFileChange,
  type Step,
  type Verbosity
} from './grouping';
import { Markdown } from './markdown';

export let Dim = styled.span`
  color: ${theme.colors.gray600};
`;

let Add = styled.span`
  color: ${theme.colors.green900};
`;

let Del = styled.span`
  color: ${theme.colors.red900};
`;

export let DiffMeta = (p: { add: number; del: number }) => (
  <>
    {p.add > 0 && <Add>+{p.add}</Add>}
    {p.add > 0 && p.del > 0 && ' '}
    {p.del > 0 && <Del>−{p.del}</Del>}
  </>
);

let headStyles = css`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  border-radius: 7px;
  font-size: 13px;
  color: ${theme.colors.gray700};
  border: 0;
  background: none;
  font: inherit;
  text-align: left;
`;

let StepRoot = styled.div<{ $enter: boolean }>`
  ${p => p.$enter && enterAnimation}
`;

let StepHead = styled.button<{ $interactive: boolean }>`
  ${headStyles};
  font-size: 13px;
  width: calc(100% + 16px);
  min-height: 28px;
  padding: 0 8px;
  margin-left: -8px;
  cursor: ${p => (p.$interactive ? 'pointer' : 'default')};

  ${p =>
    p.$interactive &&
    css`
      &:hover {
        background: ${theme.colors.gray200};
      }
    `}
`;

let StepIcon = styled.span`
  color: ${theme.colors.gray600};
  width: 16px;
  height: 16px;
  display: grid;
  place-items: center;
  flex: none;

  svg {
    width: 15px;
    height: 15px;
  }
`;

let StepVerb = styled.span`
  white-space: nowrap;
  flex: none;
`;

let StepTarget = styled.span<{ $sans?: boolean }>`
  font-family: ${p => (p.$sans ? 'inherit' : monoFont)};
  font-size: ${p => (p.$sans ? 13 : 12)}px;
  color: ${p => (p.$sans ? theme.colors.gray600 : theme.colors.gray900)};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  flex: 0 1 auto;

  ${Dim} {
    margin-left: 4px;
  }
`;

let Query = styled.span`
  color: ${theme.colors.gray800};
`;

let StepMeta = styled.span`
  margin-left: auto;
  padding-left: 8px;
  font-size: 12px;
  color: ${theme.colors.gray600};
  white-space: nowrap;
  flex: none;
  font-variant-numeric: tabular-nums;

  &:empty {
    padding: 0;
  }
`;

let StatusIcon = styled.span<{ $failed?: boolean }>`
  display: grid;
  place-items: center;
  flex: none;
  color: ${p => (p.$failed ? theme.colors.red900 : theme.colors.gray600)};

  svg {
    width: 14px;
    height: 14px;
  }
`;

let Badge = styled.span<{ $color: string }>`
  width: 16px;
  height: 16px;
  border-radius: 4px;
  display: grid;
  place-items: center;
  font-size: 9.5px;
  font-weight: 700;
  color: white;
  background: ${p => p.$color};
  flex: none;
`;

let Detail = styled.div`
  margin: 2px 0 8px 24px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 10px;
  background: ${theme.colors.gray100};
  overflow: hidden;

  pre {
    margin: 0;
    padding: 10px 12px;
    font-family: ${monoFont};
    font-size: 11.5px;
    line-height: 1.6;
    color: ${theme.colors.gray800};
    max-height: 220px;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
`;

let DetailLabel = styled.div`
  font-size: 11px;
  font-weight: 600;
  color: ${theme.colors.gray600};
  padding: 8px 12px 0;
  text-transform: uppercase;
  letter-spacing: 0.03em;

  & + pre {
    padding-top: 4px !important;
  }
`;

let DetailSeparator = styled.div`
  border-top: 1px solid ${theme.colors.gray300};
`;

let Thought = styled.div`
  padding: 10px 12px;
  font-size: 13px;
  color: ${theme.colors.gray700};
  line-height: 1.6;
  white-space: pre-wrap;
`;

let Prompt = styled.span`
  color: ${theme.colors.gray600};
`;

let ErrorText = styled.span`
  color: ${theme.colors.red900};
`;

let DiffBox = styled.div`
  font-family: ${monoFont};
  font-size: 11.5px;
  line-height: 1.65;
  max-height: 240px;
  overflow: auto;
`;

let DiffRow = styled.div<{ $type: 'context' | 'add' | 'remove' | 'fold' }>`
  padding: 0 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;

  ${p =>
    p.$type == 'add' &&
    css`
      background: color-mix(in srgb, ${theme.colors.green900} 9%, white);
      color: #1d6e58;
    `}

  ${p =>
    p.$type == 'remove' &&
    css`
      background: color-mix(in srgb, ${theme.colors.red900} 8%, white);
      color: #a3262a;
    `}

  ${p =>
    p.$type == 'fold' &&
    css`
      color: ${theme.colors.gray600};
      background: ${theme.colors.gray200};
    `}
`;

let Hits = styled.div`
  & > div {
    display: flex;
    gap: 10px;
    padding: 6px 12px;
    font-size: 12px;
  }

  & > div + div {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let HitPath = styled.span`
  font-family: ${monoFont};
  color: ${theme.colors.gray900};
  white-space: nowrap;
`;

let HitText = styled.span`
  font-family: ${monoFont};
  color: ${theme.colors.gray650};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

let Results = styled.div`
  a {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 6px 12px;
    font-size: 12px;
    text-decoration: none;
    color: inherit;
  }

  a + a {
    border-top: 1px solid ${theme.colors.gray300};
  }

  a:hover {
    background: ${theme.colors.gray200};
  }
`;

let ResultTitle = styled.span`
  color: ${theme.colors.gray900};
  font-weight: 500;
`;

let ResultUrl = styled.span`
  color: ${theme.colors.gray600};
  font-family: ${monoFont};
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

let Rows = styled.div`
  & > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 7px 12px;
    font-size: 12px;
    min-width: 0;
  }

  & > div + div {
    border-top: 1px solid ${theme.colors.gray300};
  }

  pre {
    padding: 2px 0 0 !important;
    max-height: 140px !important;
  }
`;

let RowHead = styled.span`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: ${theme.colors.gray800};
  font-weight: 500;
`;

let RowPath = styled.span`
  font-family: ${monoFont};
  color: ${theme.colors.gray900};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;

let RowTag = styled.span<{ $tone: 'default' | 'add' | 'remove' | 'failed' }>`
  margin-left: auto;
  flex: none;
  font-size: 11px;
  font-weight: 500;
  color: ${p =>
    p.$tone == 'add'
      ? theme.colors.green900
      : p.$tone == 'remove' || p.$tone == 'failed'
        ? theme.colors.red900
        : theme.colors.gray600};
`;

let operationLabels: Record<DocumentOperation['kind'], string> = {
  replace: 'Replace',
  insert_before: 'Insert before',
  insert_after: 'Insert after',
  delete: 'Delete'
};

let describeTarget = (target: string) => {
  if (target == '@title') return 'title';
  if (target == '@frontMatter') return 'front matter';
  if (target == 'doc_start') return 'start of document';
  if (target == 'doc_end') return 'end of document';
  if (target == 'selection') return 'selection';
  if (target == 'block' || target == 'anchor') return 'agent block';
  return target;
};

let changeTones: Record<SkillFileChange['op'], 'default' | 'add' | 'remove'> = {
  create: 'add',
  modify: 'default',
  delete: 'remove',
  move: 'default'
};

let providerColors: Record<string, string> = {
  metorial: '#111',
  slack: '#4a154b',
  linear: '#5e6ad2',
  github: '#24292f'
};

let stringify = (value: unknown) =>
  typeof value == 'string' ? value : (JSON.stringify(value, null, 2) ?? '');

let stepIcons: Partial<Record<Step['kind'], React.ComponentType>> = {
  read: RiFileTextLine,
  search: RiSearchLine,
  list: RiFolderOpenLine,
  shell: RiTerminalBoxLine,
  edit: RiEdit2Line,
  create: RiFileAddLine,
  delete: RiDeleteBinLine,
  web_search: RiGlobalLine,
  web_fetch: RiLinksLine,
  reasoning: RiLightbulbLine,
  todo: RiListCheck3,
  tool_search: RiToolsLine,
  document_edit: RiFileEditLine,
  skill_changes: RiSave3Line
};

export let groupIconComponents: Record<GroupIcon, React.ComponentType> = {
  agent: RiRobot2Line,
  file: RiFileTextLine,
  terminal: RiTerminalBoxLine,
  edit: RiEdit2Line,
  web: RiGlobalLine,
  plug: RiPlugLine
};

let FileTarget = (p: { path: string }) => {
  let [dir, name] = splitPath(p.path);
  return (
    <>
      {name}
      {dir && <Dim>{dir}</Dim>}
    </>
  );
};

let stepTarget = (step: Step): { node: React.ReactNode; sans?: boolean } => {
  switch (step.kind) {
    case 'read':
    case 'edit':
    case 'create':
    case 'delete':
      return { node: <FileTarget path={step.path} /> };
    case 'search':
      return {
        node: (
          <>
            <Query>{step.pattern}</Query>
            {step.path && <Dim>in {step.path}</Dim>}
          </>
        )
      };
    case 'list':
      return { node: step.path };
    case 'shell':
      return { node: step.command };
    case 'web_search':
    case 'tool_search':
      return { node: <Query>{step.query}</Query>, sans: true };
    case 'web_fetch':
      return { node: step.url.replace(/^https?:\/\//, '') };
    case 'tool':
      return {
        node: step.provider ? <Dim style={{ margin: 0 }}>{step.provider}</Dim> : null,
        sans: true
      };
    default:
      return { node: null, sans: true };
  }
};

let stepMeta = (step: Step): React.ReactNode => {
  switch (step.kind) {
    case 'read':
      if (step.fromLine == null) return null;
      return step.toLine != null && step.toLine != step.fromLine
        ? `L${step.fromLine}–${step.toLine}`
        : `L${step.fromLine}`;
    case 'search':
      return step.matches != null ? plural(step.matches, 'result') : null;
    case 'list':
      return step.count != null ? plural(step.count, 'entry', 'entries') : null;
    case 'shell':
      return step.status == 'failed' && step.exitCode != null ? (
        <Del>exit {step.exitCode}</Del>
      ) : null;
    case 'edit':
    case 'create':
      return <DiffMeta {...writeStats(step.changes)} />;
    case 'web_search':
      return step.results ? plural(step.results.length, 'result') : null;
    case 'tool_search':
      return step.status == 'running' ? null : plural(step.results.length, 'tool');
    case 'document_edit':
      return step.operations.length ? plural(step.operations.length, 'change') : null;
    case 'skill_changes': {
      let failed = step.changes.filter(change => change.status == 'failed').length;
      return (
        <>
          {plural(step.changes.length, 'file')}
          {failed > 0 && <Del> · {failed} failed</Del>}
        </>
      );
    }
    case 'tool':
      return step.decision == 'deny'
        ? 'Denied'
        : step.decision == 'approve'
          ? 'Approved'
          : null;
    default:
      return null;
  }
};

let StepDetail = ({ step }: { step: Step }): React.ReactNode => {
  switch (step.kind) {
    case 'read':
      return step.preview ? <pre>{step.preview}</pre> : null;

    case 'search':
      return step.hits?.length ? (
        <Hits>
          {step.hits.map((hit, i) => (
            <div key={i}>
              <HitPath>{hit.location}</HitPath>
              <HitText>{hit.text}</HitText>
            </div>
          ))}
        </Hits>
      ) : null;

    case 'list':
      return step.entries?.length ? <pre>{step.entries.join('\n')}</pre> : null;

    case 'shell': {
      let output = [step.stdout, step.stderr].filter(Boolean).join('\n');
      return (
        <pre>
          <Prompt>$ {step.command}</Prompt>
          {step.status != 'running' && output && (
            <>
              {'\n'}
              {step.status == 'failed' ? <ErrorText>{output}</ErrorText> : output}
            </>
          )}
        </pre>
      );
    }

    case 'edit':
    case 'create': {
      let lines = writeDiff(step.changes);
      if (!lines?.length) return null;
      return (
        <DiffBox>
          {collapseContext(lines).map((line, i) => (
            <DiffRow key={i} $type={line.type}>
              {line.type == 'fold'
                ? line.text
                : `${line.type == 'add' ? '+ ' : line.type == 'remove' ? '- ' : '  '}${line.text}`}
            </DiffRow>
          ))}
        </DiffBox>
      );
    }

    case 'web_search':
      return step.results?.length ? (
        <Results>
          {step.results.map((result, i) => (
            <a key={i} href={result.url} target="_blank" rel="noreferrer noopener">
              <ResultTitle>{result.title}</ResultTitle>
              <ResultUrl>{result.url}</ResultUrl>
            </a>
          ))}
        </Results>
      ) : null;

    case 'web_fetch':
      return step.content ? <pre>{step.content.slice(0, 2000)}</pre> : null;

    case 'tool': {
      let hasResult = step.status != 'running' && (step.error || step.output !== undefined);
      return (
        <>
          <DetailLabel>Input</DetailLabel>
          <pre>{stringify(step.input)}</pre>
          {hasResult && (
            <>
              <DetailSeparator />
              <DetailLabel>{step.error ? 'Error' : 'Output'}</DetailLabel>
              <pre>{step.error ?? stringify(step.output)}</pre>
            </>
          )}
        </>
      );
    }

    case 'reasoning':
      return step.text.trim() ? <Thought>{step.text}</Thought> : null;

    case 'tool_search':
      return step.results.length ? <pre>{step.results.join('\n')}</pre> : null;

    case 'document_edit':
      return (
        <Rows>
          {step.operations.map((operation, i) => (
            <div key={i}>
              <RowHead>
                {operationLabels[operation.kind]} · {describeTarget(operation.target)}
                {operation.targetEnd ? ` – ${describeTarget(operation.targetEnd)}` : ''}
              </RowHead>
              {operation.content && <pre>{operation.content}</pre>}
              {operation.error && <ErrorText>{operation.error}</ErrorText>}
            </div>
          ))}
          {step.error && (
            <div>
              <ErrorText>{step.error}</ErrorText>
            </div>
          )}
        </Rows>
      );

    case 'skill_changes':
      return (
        <Rows>
          {step.changes.map((change, i) => (
            <div key={`${change.path}:${i}`}>
              <RowHead>
                <RowPath title={change.error ?? change.path}>
                  {change.fromPath ? `${change.fromPath} → ${change.path}` : change.path}
                </RowPath>
                <RowTag $tone={change.status == 'failed' ? 'failed' : changeTones[change.op]}>
                  {change.status == 'failed' ? 'failed' : change.op}
                </RowTag>
              </RowHead>
              {change.error && <ErrorText>{change.error}</ErrorText>}
            </div>
          ))}
        </Rows>
      );

    default:
      return null;
  }
};

let hasDetail = (step: Step) => {
  switch (step.kind) {
    case 'read':
      return !!step.preview;
    case 'search':
      return !!step.hits?.length;
    case 'list':
      return !!step.entries?.length;
    case 'edit':
    case 'create':
      return !!writeDiff(step.changes)?.length;
    case 'web_search':
      return !!step.results?.length;
    case 'web_fetch':
      return !!step.content;
    case 'reasoning':
      return !!step.text.trim();
    case 'tool_search':
      return !!step.results.length;
    case 'document_edit':
      return !!step.operations.length || !!step.error;
    case 'delete':
    case 'todo':
      return false;
    default:
      return true;
  }
};

let StepStatusIcon = ({ step }: { step: Step }) => {
  if (step.status == 'running') return <Spinner />;
  if (step.status == 'failed') {
    return (
      <StatusIcon $failed>
        <RiCloseCircleFill />
      </StatusIcon>
    );
  }
  if (step.status == 'cancelled') {
    return (
      <StatusIcon>
        <RiStopCircleLine />
      </StatusIcon>
    );
  }
  return null;
};

let SubagentChip = styled.span<{ $failed: boolean }>`
  width: 18px;
  height: 18px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  flex: none;
  background: ${p =>
    p.$failed
      ? `color-mix(in srgb, ${theme.colors.red900} 10%, transparent)`
      : theme.colors.gray250};
  color: ${p => (p.$failed ? theme.colors.red900 : theme.colors.gray800)};

  svg {
    width: 12px;
    height: 12px;
  }
`;

let SubagentName = styled.span`
  font-weight: 500;
  color: ${theme.colors.gray900};
  white-space: nowrap;
  flex: none;
`;

let SubagentTask = styled.span`
  color: ${theme.colors.gray600};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  flex: 0 1 auto;
`;

let SubagentLive = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  height: 20px;
  padding-left: 26px;
  font-size: 12px;
  color: ${theme.colors.gray600};
  min-width: 0;

  svg {
    width: 12px;
    height: 12px;
    flex: none;
  }

  span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

let SubagentBody = styled.div`
  margin: 2px 0 6px 8px;
  padding-left: 16px;
  border-left: 1px dashed ${theme.colors.gray400};
  display: flex;
  flex-direction: column;
`;

let SubagentResult = styled.div<{ $failed: boolean }>`
  margin: 6px 0 2px;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid
    ${p =>
      p.$failed
        ? `color-mix(in srgb, ${theme.colors.red900} 28%, transparent)`
        : theme.colors.gray300};
  background: ${p =>
    p.$failed ? `color-mix(in srgb, ${theme.colors.red900} 4%, white)` : theme.colors.gray100};
  font-size: 13px;
  color: ${p => (p.$failed ? '#9f1d22' : theme.colors.gray800)};
  overflow-wrap: anywhere;
`;

let SubagentResultLabel = styled.div`
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: ${theme.colors.gray600};

  svg {
    width: 12px;
    height: 12px;
  }
`;

let SubagentStepView = ({ step }: { step: Extract<Step, { kind: 'subagent' }> }) => {
  let context = useTranscriptContext();
  let [open, toggle] = useDisclosure(`s_${step.id}`, false);
  let [enter] = React.useState(() => step.status == 'running');

  let running = step.status == 'running';
  let failed = step.status == 'failed';
  let name = agentName(step.name);
  let meta = [
    step.steps.length ? plural(step.steps.length, 'step') : null,
    !running && step.seconds ? formatDuration(step.seconds) : null
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <StepRoot $enter={enter}>
      <StepHead type="button" $interactive onClick={toggle} aria-expanded={open}>
        <SubagentChip $failed={failed}>
          <RiRobot2Line />
        </SubagentChip>
        <SubagentName>{running ? <Shimmer>{name}</Shimmer> : name}</SubagentName>
        <SubagentTask>{step.task}</SubagentTask>
        <StepMeta>{meta}</StepMeta>
        <StepStatusIcon step={step} />
        <Chevron open={open} />
      </StepHead>

      {running && !open && (
        <SubagentLive>
          <RiCornerDownRightLine />
          <span>{subagentCurrentLabel(step)}</span>
        </SubagentLive>
      )}

      <Collapse open={open}>
        <SubagentBody>
          {step.steps.map(inner => (
            <StepView key={inner.id} step={inner} />
          ))}
          {failed && step.error ? (
            <SubagentResult $failed>
              <SubagentResultLabel>Failed</SubagentResultLabel>
              {step.error}
            </SubagentResult>
          ) : (
            step.result && (
              <SubagentResult $failed={false}>
                <SubagentResultLabel>
                  <RiReplyLine />
                  Returned to {context.agent.shortName}
                </SubagentResultLabel>
                <Markdown text={step.result} interim />
              </SubagentResult>
            )
          )}
        </SubagentBody>
      </Collapse>
    </StepRoot>
  );
};

export let StepView = ({ step }: { step: Step }) =>
  step.kind == 'subagent' ? <SubagentStepView step={step} /> : <BasicStepView step={step} />;

let BasicStepView = ({ step }: { step: Step }) => {
  let interactive = hasDetail(step);
  let [open, toggle] = useDisclosure(`s_${step.id}`, false);
  let [enter] = React.useState(() => step.status == 'running');

  let Icon = stepIcons[step.kind];
  let target = stepTarget(step);
  let verb = stepVerb(step);
  let running = step.status == 'running';

  return (
    <StepRoot $enter={enter}>
      <StepHead
        type="button"
        $interactive={interactive}
        onClick={interactive ? toggle : undefined}
        tabIndex={interactive ? 0 : -1}
        aria-expanded={interactive ? open : undefined}
      >
        {step.kind == 'tool' ? (
          <Badge $color={providerColors[(step.provider ?? '').toLowerCase()] ?? '#555'}>
            {(step.provider ?? step.name).charAt(0).toUpperCase()}
          </Badge>
        ) : (
          <StepIcon>{Icon && <Icon />}</StepIcon>
        )}
        <StepVerb>{running ? <Shimmer>{verb}</Shimmer> : verb}</StepVerb>
        {target.node && <StepTarget $sans={target.sans}>{target.node}</StepTarget>}
        <StepMeta>{stepMeta(step)}</StepMeta>
        <StepStatusIcon step={step} />
        {interactive && <Chevron open={open} />}
      </StepHead>

      {interactive && (
        <Collapse open={open}>
          <Detail>
            <StepDetail step={step} />
          </Detail>
        </Collapse>
      )}
    </StepRoot>
  );
};

let GroupRoot = styled.div<{ $enter: boolean }>`
  ${p => p.$enter && enterAnimation}
`;

let GroupHead = styled.button`
  ${headStyles};
  height: 30px;
  padding: 0 8px;
  margin-left: -8px;
  border-radius: 8px;
  max-width: calc(100% + 16px);
  cursor: pointer;
  transition: background 0.12s;

  &:hover {
    background: ${theme.colors.gray200};
  }
`;

let GroupTitle = styled.span`
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;

let GroupCount = styled.span`
  color: ${theme.colors.gray550};
  white-space: nowrap;
`;

let GroupIcons = styled.span`
  display: inline-flex;
  gap: 2px;
  color: ${theme.colors.gray600};
  flex: none;

  svg {
    width: 14px;
    height: 14px;
  }
`;

export let FailTag = styled.span`
  font-size: 11px;
  font-weight: 600;
  color: ${theme.colors.red900};
  background: color-mix(in srgb, ${theme.colors.red900} 9%, transparent);
  padding: 1px 7px;
  border-radius: 99px;
  white-space: nowrap;
`;

let GroupBody = styled.div`
  margin: 2px 0 4px 7px;
  padding-left: 14px;
  border-left: 1px solid ${theme.colors.gray350};
  display: flex;
  flex-direction: column;
`;

export let GroupView = (p: { group: GroupSegment; active: boolean; verbosity: Verbosity }) => {
  let [open, toggle] = useDisclosure(
    p.group.id,
    groupDefaultOpen({ active: p.active, verbosity: p.verbosity })
  );
  let [enter] = React.useState(() => p.active);

  if (p.group.steps.length == 1) return <StepView step={p.group.steps[0]!} />;

  let runningLabel = groupRunningLabel(p.group);
  let failed = groupFailedCount(p.group);
  let parallel = groupParallelAgents(p.group);

  return (
    <GroupRoot $enter={enter}>
      <GroupHead type="button" onClick={toggle} aria-expanded={open}>
        {runningLabel ? (
          <>
            <Spinner />
            <GroupTitle>
              <Shimmer>{runningLabel}</Shimmer>
            </GroupTitle>
            {!(parallel > 1 && parallel == p.group.steps.length) && (
              <GroupCount>{plural(p.group.steps.length, 'step')}</GroupCount>
            )}
          </>
        ) : (
          <>
            <GroupIcons>
              {groupIcons(p.group.steps).map(icon => {
                let Icon = groupIconComponents[icon];
                return <Icon key={icon} />;
              })}
            </GroupIcons>
            <GroupTitle>{summarize(p.group.steps)}</GroupTitle>
            {failed > 0 && <FailTag>{failed} failed</FailTag>}
          </>
        )}
        <Chevron open={open} />
      </GroupHead>

      <Collapse open={open}>
        <GroupBody>
          {p.group.steps.map(step => (
            <StepView key={step.id} step={step} />
          ))}
        </GroupBody>
      </Collapse>
    </GroupRoot>
  );
};
