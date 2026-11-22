import {
  useDeleteAssistantMessageFeedback,
  useSetAssistantMessageFeedback,
  type AssistantConversationHistoryNode,
  type AssistantFeedbackReason
} from '@metorial/state';
import { Button, theme, Tooltip, useCopy } from '@metorial/ui';
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCloseLine,
  RiEditLine,
  RiErrorWarningLine,
  RiFileAddLine,
  RiFileCopyLine,
  RiFileEditLine,
  RiGitCommitLine,
  RiInformationLine,
  RiRefreshLine,
  RiStopCircleLine,
  RiThumbDownFill,
  RiThumbDownLine,
  RiThumbUpFill,
  RiThumbUpLine
} from '@remixicon/react';
import { useEffect, useMemo, useState } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import styled, { css, keyframes } from 'styled-components';
import { AgentOrb } from '../agentOrb';
import { MessageAttachmentView } from '../messageAttachments';
import {
  Chevron,
  Collapse,
  ease,
  enterAnimation,
  IconButton,
  monoFont,
  shadowSmall,
  Shimmer
} from '../primitives';
import { useTranscriptContext } from './context';
import { useDisclosure } from './disclosure';
import {
  allItems,
  changedFiles,
  collapseContext,
  displayPath,
  plural,
  splitPath,
  writeDiff,
  type ChangedFile,
  type DoneTurnLayout,
  type LiveTurnLayout,
  type TurnLayout
} from './grouping';
import { Markdown } from './markdown';
import { Callout, CalloutBody, CalloutSub, SegmentView } from './segments';
import { DiffMeta, Dim } from './steps';
import { getUserAttachments, getUserText, type Turn, type UserAttachment } from './turns';

let TurnRoot = styled.section`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 22px 0 6px;

  &:first-child {
    padding-top: 30px;
  }
`;

let UserRow = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
`;

let UserBubble = styled.div`
  background: ${theme.colors.gray250};
  border-radius: 18px;
  padding: 9px 14px;
  max-width: 82%;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

let UserAttachments = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  max-width: 82%;
`;

let UserAttachmentList = (p: { attachments: UserAttachment[] }) =>
  p.attachments.length ? (
    <UserAttachments>
      {p.attachments.map(part => (
        <MessageAttachmentView key={part.attachmentId} part={part} />
      ))}
    </UserAttachments>
  ) : null;

let UserActions = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  opacity: 0;
  transition: opacity 0.15s;

  ${UserRow}:hover & {
    opacity: 1;
  }
`;

let EditBox = styled.div`
  width: 100%;
  max-width: 82%;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 14px;
  background: ${theme.colors.background};
  box-shadow: ${shadowSmall};
  padding: 10px 12px 8px;

  &:focus-within {
    border-color: ${theme.colors.gray550};
  }

  textarea {
    width: 100%;
    border: 0;
    outline: 0;
    resize: none;
    background: transparent;
    font: inherit;
    font-size: 14px;
    line-height: 1.55;
    padding: 0;
    display: block;
    color: ${theme.colors.foreground};
  }
`;

let EditFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 8px;
`;

let AssistantColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
`;

let ThinkingRow = styled.div`
  font-size: 13px;
  height: 28px;
  display: flex;
  align-items: center;
  gap: 8px;
  ${enterAnimation}
`;

let FoldHead = styled.button<{ $failed: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 26px;
  color: ${theme.colors.gray650};
  font-size: 13px;
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  cursor: pointer;
  text-align: left;

  &:hover {
    color: ${theme.colors.gray900};
  }

  & > span:first-child {
    font-weight: 500;
    white-space: nowrap;
    color: ${p => (p.$failed ? theme.colors.red900 : 'inherit')};
  }
`;

let FoldMeta = styled.span`
  color: ${theme.colors.gray550};
  white-space: nowrap;
`;

let FoldLine = styled.span`
  flex: 1;
  height: 1px;
  background: ${theme.colors.gray350};
  margin-left: 6px;
`;

let FoldBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 0 6px;
`;

let Note = styled.div`
  font-size: 13px;
  color: ${theme.colors.gray600};
  display: flex;
  align-items: center;
  gap: 6px;

  svg {
    width: 15px;
    height: 15px;
    flex: none;
  }
`;

let Files = styled.div`
  border: 1px solid ${theme.colors.gray350};
  border-radius: 12px;
  overflow: hidden;
`;

let FilesHead = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px 8px 12px;
  font-size: 13px;
  background: ${theme.colors.gray100};

  & > svg {
    width: 15px;
    height: 15px;
    color: ${theme.colors.gray600};
    flex: none;
  }

  & > button {
    margin-left: auto;
  }
`;

let FilesTitle = styled.span`
  font-weight: 500;
`;

let FilesStats = styled.span`
  font-family: ${monoFont};
  font-size: 12px;
`;

let FileRow = styled.div`
  border-top: 1px solid ${theme.colors.gray300};
`;

let FileRowHead = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  font-size: 12px;

  & > svg {
    width: 14px;
    height: 14px;
    color: ${theme.colors.gray600};
    flex: none;
  }
`;

let FilePath = styled.span`
  font-family: ${monoFont};
  color: ${theme.colors.gray900};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

let FileStats = styled.span`
  margin-left: auto;
  font-family: ${monoFont};
  font-size: 11.5px;
  white-space: nowrap;
`;

let FileDiff = styled.div`
  font-family: ${monoFont};
  font-size: 11.5px;
  line-height: 1.65;
  max-height: 240px;
  overflow: auto;
  border-top: 1px solid ${theme.colors.gray300};
  background: ${theme.colors.gray100};
`;

let FileDiffRow = styled.div<{ $type: 'context' | 'add' | 'remove' | 'fold' }>`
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

let MessageActions = styled.div<{ $visible: boolean }>`
  display: flex;
  align-items: center;
  gap: 2px;
  margin: -4px 0 0 -6px;
  opacity: ${p => (p.$visible ? 1 : 0)};
  transition: opacity 0.15s;

  ${TurnRoot}:hover & {
    opacity: 1;
  }
`;

let SiblingPager = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0;
  font-size: 12px;
  color: ${theme.colors.gray600};
  font-variant-numeric: tabular-nums;
`;

let thanksAnimation = keyframes`
  0% { opacity: 0; transform: translateX(-4px); }
  10%, 80% { opacity: 1; transform: none; }
  100% { opacity: 0; }
`;

let Thanks = styled.span`
  margin-left: 6px;
  font-size: 12px;
  color: ${theme.colors.gray600};
  animation: ${thanksAnimation} 2.8s ${ease} forwards;
`;

let FeedbackBox = styled.div`
  margin: 8px 0 2px;
  padding: 10px 12px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
  background: ${theme.colors.background};
  box-shadow: ${shadowSmall};
`;

let FeedbackSlot = styled.div`
  padding: 0 4px 6px;
  margin: 0 -4px;
`;

let FeedbackHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: -2px -4px 8px 0;
  font-size: 13px;
  font-weight: 500;
  color: ${theme.colors.gray900};
`;

let FeedbackChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
`;

let FeedbackChip = styled.button<{ $active: boolean }>`
  height: 26px;
  padding: 0 10px;
  border: 1px solid ${p => (p.$active ? theme.colors.gray900 : theme.colors.gray400)};
  border-radius: 13px;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  color: ${p => (p.$active ? 'white' : theme.colors.gray750)};
  background: ${p => (p.$active ? theme.colors.gray900 : theme.colors.background)};
  transition:
    background 0.12s,
    border-color 0.12s,
    color 0.12s;

  &:hover {
    background: ${p => (p.$active ? theme.colors.gray900 : theme.colors.gray150)};
  }
`;

let FeedbackTextarea = styled(TextareaAutosize)`
  display: block;
  width: 100%;
  resize: none;
  border: 1px solid ${theme.colors.gray350};
  border-radius: 8px;
  padding: 7px 9px;
  font: inherit;
  font-size: 13px;
  line-height: 1.45;
  color: ${theme.colors.foreground};
  background: ${theme.colors.gray100};
  outline: none;
  transition:
    border-color 0.12s,
    background 0.12s;

  &:focus {
    border-color: ${theme.colors.gray500};
    background: ${theme.colors.background};
  }

  &::placeholder {
    color: ${theme.colors.gray550};
  }
`;

let FeedbackFooter = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
`;

let FeedbackNote = styled.span`
  flex: 1;
  font-size: 11.5px;
  color: ${theme.colors.gray550};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

let feedbackReasons: { id: AssistantFeedbackReason; label: string }[] = [
  { id: 'incorrect', label: 'Incorrect' },
  { id: 'ignored_instructions', label: 'Didn’t follow instructions' },
  { id: 'missed_context', label: 'Missed context' },
  { id: 'too_long', label: 'Too long' },
  { id: 'too_slow', label: 'Too slow' }
];

let SiblingNavigation = (p: { node: AssistantConversationHistoryNode | undefined }) => {
  let context = useTranscriptContext();
  let node = p.node;
  if (!node || node.siblings.length < 2) return null;

  return (
    <SiblingPager>
      <IconButton
        $size="sm"
        aria-label="Previous Version"
        disabled={!node.previousSibling || context.isBusy}
        onClick={() => node.previousSibling && context.selectMessage(node.previousSibling.id)}
      >
        <RiArrowLeftSLine />
      </IconButton>
      {node.siblingIndex + 1}/{node.siblings.length}
      <IconButton
        $size="sm"
        aria-label="Next Version"
        disabled={!node.nextSibling || context.isBusy}
        onClick={() => node.nextSibling && context.selectMessage(node.nextSibling.id)}
      >
        <RiArrowRightSLine />
      </IconButton>
    </SiblingPager>
  );
};

let UserMessage = ({ turn }: { turn: Turn }) => {
  let context = useTranscriptContext();
  let message = turn.userMessage;
  let text = turn.userText ?? getUserText(message);
  let attachments = useMemo(() => getUserAttachments(message), [message]);
  let { copy } = useCopy(text);
  let [editing, setEditing] = useState<string | null>(null);
  let [submitting, setSubmitting] = useState(false);

  let submit = async () => {
    if (!message || (!editing?.trim() && !attachments.length) || submitting) return;
    setSubmitting(true);
    let ok = await context.submitEdit(message, (editing ?? '').trim());
    setSubmitting(false);
    if (ok) setEditing(null);
  };

  if (editing != null) {
    return (
      <UserRow>
        <UserAttachmentList attachments={attachments} />
        <EditBox>
          <TextareaAutosize
            autoFocus
            minRows={1}
            maxRows={8}
            value={editing}
            onChange={event => setEditing(event.currentTarget.value)}
            onKeyDown={event => {
              if (event.key == 'Escape') setEditing(null);
              if (event.key == 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void submit();
              }
            }}
          />
          <EditFooter>
            <Button
              size="1"
              variant="ghost"
              onClick={() => setEditing(null)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              size="1"
              onClick={() => void submit()}
              loading={submitting}
              disabled={!editing.trim() && !attachments.length}
            >
              Send
            </Button>
          </EditFooter>
        </EditBox>
      </UserRow>
    );
  }

  if (!message || context.readOnly) {
    return (
      <UserRow>
        <UserAttachmentList attachments={attachments} />
        {text && <UserBubble>{text}</UserBubble>}
      </UserRow>
    );
  }

  return (
    <UserRow>
      <UserAttachmentList attachments={attachments} />
      {text && <UserBubble>{text}</UserBubble>}
      <UserActions>
        <SiblingNavigation node={context.getNode(message.id)} />
        <Tooltip content="Copy">
          <IconButton $size="sm" aria-label="Copy" onClick={() => copy()}>
            <RiFileCopyLine />
          </IconButton>
        </Tooltip>
        <Tooltip content="Edit">
          <IconButton
            $size="sm"
            aria-label="Edit"
            disabled={context.isBusy}
            onClick={() => setEditing(text)}
          >
            <RiEditLine />
          </IconButton>
        </Tooltip>
      </UserActions>
    </UserRow>
  );
};

let LiveColumn = (p: { layout: LiveTurnLayout }) => {
  let context = useTranscriptContext();

  return (
    <>
      {p.layout.segments.map(segment => (
        <SegmentView
          key={segment.id}
          segment={segment}
          active={segment.id == p.layout.activeGroupId}
          streaming
          verbosity={context.verbosity}
        />
      ))}
      {p.layout.showThinking && (
        <ThinkingRow key={`thinking_${p.layout.segments.length}`}>
          <AgentOrb
            size={14}
            state="working"
            variant={context.orbVariant}
            assistantSlug={context.agent.slug}
          />
          <Shimmer>{p.layout.thinkingLabel}</Shimmer>
        </ThinkingRow>
      )}
    </>
  );
};

let Fold = (p: { fold: NonNullable<DoneTurnLayout['fold']> }) => {
  let context = useTranscriptContext();
  let [open, toggle] = useDisclosure(p.fold.id, p.fold.defaultOpen);

  return (
    <div>
      <FoldHead type="button" $failed={p.fold.failed} onClick={toggle} aria-expanded={open}>
        <span>{p.fold.label}</span>
        {p.fold.meta && <FoldMeta>· {p.fold.meta}</FoldMeta>}
        <Chevron open={open} />
        <FoldLine />
      </FoldHead>
      <Collapse open={open}>
        <FoldBody>
          {p.fold.segments.map(segment => (
            <SegmentView
              key={segment.id}
              segment={segment}
              inFold
              verbosity={context.verbosity}
            />
          ))}
        </FoldBody>
      </Collapse>
    </div>
  );
};

let FilesCard = (p: { turn: Turn; files: ChangedFile[] }) => {
  let [expanded, setExpanded] = useState(false);
  let add = p.files.reduce((sum, file) => sum + file.add, 0);
  let del = p.files.reduce((sum, file) => sum + file.del, 0);

  let diffsByPath = useMemo(() => {
    let diffs = new Map<string, ReturnType<typeof collapseContext>>();
    if (!expanded) return diffs;

    for (let item of allItems(p.turn.items)) {
      if (item.type != 'files/write' || item.status == 'failed') continue;
      let lines = writeDiff(item.changes);
      if (!lines) continue;
      let path = displayPath(item.path);
      diffs.set(path, [...(diffs.get(path) ?? []), ...collapseContext(lines)]);
    }

    return diffs;
  }, [expanded, p.turn.items]);

  return (
    <Files>
      <FilesHead>
        <RiGitCommitLine />
        <FilesTitle>{plural(p.files.length, 'file')} changed</FilesTitle>
        <FilesStats>
          <DiffMeta add={add} del={del} />
        </FilesStats>
        <Button size="1" variant="outline" onClick={() => setExpanded(value => !value)}>
          {expanded ? 'Hide Changes' : 'View Changes'}
        </Button>
      </FilesHead>
      {p.files.map(file => {
        let [dir, name] = splitPath(file.path);
        let diff = diffsByPath.get(file.path);

        return (
          <FileRow key={file.path}>
            <FileRowHead>
              {file.kind == 'create' ? <RiFileAddLine /> : <RiFileEditLine />}
              <FilePath>
                {name} {dir && <Dim>{dir}</Dim>}
              </FilePath>
              <FileStats>
                <DiffMeta add={file.add} del={file.del} />
              </FileStats>
            </FileRowHead>
            {diff && diff.length > 0 && (
              <FileDiff>
                {diff.map((line, i) => (
                  <FileDiffRow key={i} $type={line.type}>
                    {line.type == 'fold'
                      ? line.text
                      : `${line.type == 'add' ? '+ ' : line.type == 'remove' ? '- ' : '  '}${line.text}`}
                  </FileDiffRow>
                ))}
              </FileDiff>
            )}
          </FileRow>
        );
      })}
    </Files>
  );
};

let FeedbackControls = (p: { turn: Turn; finalText: string; isLast: boolean }) => {
  let context = useTranscriptContext();
  let message = p.turn.assistantMessage!;
  let { copy } = useCopy(p.finalText);
  let setFeedback = useSetAssistantMessageFeedback();
  let deleteFeedback = useDeleteAssistantMessageFeedback();

  let serverRating = message.myFeedback?.rating ?? null;
  let [rating, setRating] = useState(serverRating);
  let [boxOpen, setBoxOpen] = useState(false);
  let [reasons, setReasons] = useState<AssistantFeedbackReason[]>([]);
  let [comment, setComment] = useState('');
  let [thanksAt, setThanksAt] = useState<number | null>(null);
  let [regenerating, setRegenerating] = useState(false);

  useEffect(() => setRating(serverRating), [serverRating]);

  useEffect(() => {
    if (!thanksAt) return;
    let timeout = window.setTimeout(() => setThanksAt(null), 2800);
    return () => window.clearTimeout(timeout);
  }, [thanksAt]);

  let messageScope = { ...context.scope, assistantMessageId: message.id };

  let rate = async (next: 'positive' | 'negative') => {
    if (rating == next) {
      setRating(null);
      setBoxOpen(false);
      await deleteFeedback.mutate(messageScope);
      return;
    }

    setRating(next);

    if (next == 'negative') {
      setReasons([]);
      setComment('');
      setBoxOpen(true);
    } else {
      setBoxOpen(false);
      setThanksAt(Date.now());
    }

    let [, error] = await setFeedback.mutate({ ...messageScope, rating: next });
    if (error) setRating(serverRating);
  };

  let submitReasons = async () => {
    let [, error] = await setFeedback.mutate({
      ...messageScope,
      rating: 'negative',
      reasons,
      comment: comment.trim() || undefined
    });
    if (error) return;
    setBoxOpen(false);
    setThanksAt(Date.now());
  };

  let regenerate = async () => {
    setRegenerating(true);
    await context.regenerate(p.turn);
    setRegenerating(false);
  };

  return (
    <>
      <MessageActions $visible={p.isLast || !!rating || boxOpen}>
        <SiblingNavigation node={context.getNode(message.id)} />
        <Tooltip content="Copy">
          <IconButton $size="sm" aria-label="Copy" onClick={() => copy()}>
            <RiFileCopyLine />
          </IconButton>
        </Tooltip>
        <Tooltip content="Good Response">
          <IconButton
            $size="sm"
            $active={rating == 'positive'}
            aria-label="Good Response"
            onClick={() => void rate('positive')}
          >
            {rating == 'positive' ? <RiThumbUpFill /> : <RiThumbUpLine />}
          </IconButton>
        </Tooltip>
        <Tooltip content="Bad Response">
          <IconButton
            $size="sm"
            $active={rating == 'negative'}
            aria-label="Bad Response"
            onClick={() => void rate('negative')}
          >
            {rating == 'negative' ? <RiThumbDownFill /> : <RiThumbDownLine />}
          </IconButton>
        </Tooltip>
        <Tooltip content="Retry">
          <IconButton
            $size="sm"
            aria-label="Retry"
            disabled={context.isBusy || regenerating}
            onClick={() => void regenerate()}
          >
            <RiRefreshLine />
          </IconButton>
        </Tooltip>
        {thanksAt && <Thanks key={thanksAt}>Thanks for the feedback</Thanks>}
      </MessageActions>

      <Collapse open={boxOpen} duration={0.34}>
        <FeedbackSlot>
          <FeedbackBox>
            <FeedbackHead>
              <span>What went wrong?</span>
              <IconButton $size="sm" aria-label="Close" onClick={() => setBoxOpen(false)}>
                <RiCloseLine />
              </IconButton>
            </FeedbackHead>
            <FeedbackChips>
              {feedbackReasons.map(reason => {
                let active = reasons.includes(reason.id);
                return (
                  <FeedbackChip
                    key={reason.id}
                    type="button"
                    $active={active}
                    onClick={() =>
                      setReasons(current =>
                        active
                          ? current.filter(id => id != reason.id)
                          : [...current, reason.id]
                      )
                    }
                  >
                    {reason.label}
                  </FeedbackChip>
                );
              })}
            </FeedbackChips>
            <FeedbackTextarea
              minRows={2}
              maxRows={6}
              placeholder="Add details (optional)…"
              value={comment}
              onChange={event => setComment(event.currentTarget.value)}
            />
            <FeedbackFooter>
              <FeedbackNote>Shared with the Metorial team to improve agents</FeedbackNote>
              <Button
                size="1"
                variant="ghost"
                onClick={() => setBoxOpen(false)}
                disabled={setFeedback.isLoading}
              >
                Skip
              </Button>
              <Button
                size="1"
                onClick={() => void submitReasons()}
                disabled={!reasons.length && !comment.trim()}
                loading={setFeedback.isLoading}
              >
                Send Feedback
              </Button>
            </FeedbackFooter>
          </FeedbackBox>
        </FeedbackSlot>
      </Collapse>
    </>
  );
};

let messageText = (item: DoneTurnLayout['finalMessage']) =>
  item?.message.parts.map(part => (part.type == 'text' ? part.text : '')).join('') ?? '';

let DoneColumn = (p: { turn: Turn; layout: DoneTurnLayout; isLast: boolean }) => {
  let context = useTranscriptContext();
  let { turn, layout } = p;
  let files = useMemo(() => changedFiles(turn.items), [turn.items]);
  let [retrying, setRetrying] = useState(false);
  let finalText = messageText(layout.finalMessage);
  let lastError = [...turn.items].reverse().find(item => item.type == 'error');
  let errorMessage =
    turn.assistantMessage?.run?.error?.message ??
    (lastError?.type == 'error' ? lastError.error.message : null) ??
    'Something went wrong.';

  let retry = async () => {
    setRetrying(true);
    await context.regenerate(turn);
    setRetrying(false);
  };

  return (
    <>
      {layout.fold && <Fold fold={layout.fold} />}
      {layout.finalMessage && <Markdown text={finalText} />}
      {layout.pinned.map(segment => (
        <SegmentView key={segment.id} segment={segment} verbosity={context.verbosity} />
      ))}

      {turn.status == 'completed' && !layout.finalMessage && (
        <Note>
          <RiInformationLine />
          Finished without a summary.
        </Note>
      )}

      {turn.status == 'failed' && (
        <Callout>
          <RiErrorWarningLine />
          <CalloutBody>
            {errorMessage}
            <CalloutSub>
              Your progress above is saved. Retrying continues from the last completed step.
            </CalloutSub>
          </CalloutBody>
          {turn.assistantMessage && !context.readOnly && (
            <Button
              size="1"
              variant="outline"
              iconLeft={<RiRefreshLine />}
              onClick={() => void retry()}
              loading={retrying}
              disabled={context.isBusy}
            >
              Retry
            </Button>
          )}
        </Callout>
      )}

      {turn.status == 'cancelled' && !layout.questionDismissed && (
        <Note>
          <RiStopCircleLine />
          You stopped this response.
        </Note>
      )}

      {layout.finalMessage && files.length > 0 && <FilesCard turn={turn} files={files} />}

      {layout.finalMessage && turn.assistantMessage && !context.readOnly && (
        <FeedbackControls turn={turn} finalText={finalText} isLast={p.isLast} />
      )}
    </>
  );
};

export let TurnView = (p: { turn: Turn; layout: TurnLayout; isLast: boolean }) => (
  <TurnRoot>
    {(p.turn.userMessage || p.turn.userText) && <UserMessage turn={p.turn} />}
    <AssistantColumn>
      {p.layout.kind == 'live' ? (
        <LiveColumn layout={p.layout} />
      ) : (
        <DoneColumn turn={p.turn} layout={p.layout} isLast={p.isLast} />
      )}
    </AssistantColumn>
  </TurnRoot>
);
