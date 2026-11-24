import type { Question } from '@metorial/module-product-assistant';
import { encodeActionValue } from '@metorial/module-slack/src/lib/actions';
import {
  actingAsBlock,
  escapeMrkdwn,
  markdownBlock,
  slackBlockKit,
  type SlackBlock
} from '@metorial/module-slack/src/lib/blocks';
import { assistantSlackActionIds, assistantSlackViewIds } from './actions';
import type { PendingApproval } from './render';

let { plain, section, context, button, actions, truncate } = slackBlockKit;

let formatApprovalInput = (input: unknown) => {
  if (input === undefined || input === null) return null;

  let text: string;
  try {
    text = typeof input == 'string' ? input : JSON.stringify(input, null, 2);
  } catch {
    return null;
  }

  if (!text || text == '{}') return null;
  return `\`\`\`${truncate(text, 1200).replace(/```/g, "'''")}\`\`\``;
};

export let approvalBlocks = (d: {
  approval: PendingApproval;
  slackConversationId: string;
  assistantMessageId: string;
  actingAs?: string | null;
}): SlackBlock[] => {
  let value = { s: d.slackConversationId, m: d.assistantMessageId, t: d.approval.toolCallId };
  let destructive = d.approval.effect == 'destructive';
  let input = formatApprovalInput(d.approval.input);

  let elements = destructive
    ? [
        button({
          text: 'Approve',
          actionId: assistantSlackActionIds.approve,
          value,
          style: 'danger',
          confirm: {
            title: 'Approve this action?',
            text: `*${escapeMrkdwn(d.approval.title)}* can't be undone.`,
            confirm: 'Approve'
          }
        }),
        button({ text: 'Deny', actionId: assistantSlackActionIds.deny, value })
      ]
    : [
        button({
          text: 'Approve',
          actionId: assistantSlackActionIds.approve,
          value,
          style: 'primary'
        }),
        button({
          text: 'Approve for this conversation',
          actionId: assistantSlackActionIds.approveConversation,
          value
        }),
        button({
          text: 'Always allow',
          actionId: assistantSlackActionIds.approveAlways,
          value
        }),
        button({
          text: 'Deny',
          actionId: assistantSlackActionIds.deny,
          value,
          style: 'danger'
        })
      ];

  return [
    section(
      `${destructive ? ':warning: ' : ''}*${escapeMrkdwn(d.approval.title)}* needs your approval\n\`${d.approval.method.toUpperCase()} ${escapeMrkdwn(d.approval.path)}\``
    ),
    ...(input ? [section(input)] : []),
    ...(d.actingAs ? [actingAsBlock(d.actingAs)] : []),
    actions(elements)
  ];
};

export let questionBlocks = (d: {
  question: Question;
  index: number;
  total: number;
  slackConversationId: string;
  assistantMessageId: string;
  toolCallId: string;
  actingAs?: string | null;
}): SlackBlock[] => {
  let value = {
    s: d.slackConversationId,
    m: d.assistantMessageId,
    t: d.toolCallId,
    q: d.question.id
  };
  let options = d.question.options ?? [];
  let heading = `${d.total > 1 ? `(${d.index + 1}/${d.total}) ` : ''}*${escapeMrkdwn(d.question.title)}*`;

  let blocks: SlackBlock[] = [
    section(
      d.question.description ? `${heading}\n${escapeMrkdwn(d.question.description)}` : heading
    )
  ];

  if (d.question.multiSelect && options.length) {
    blocks.push({
      type: 'actions',
      block_id: `pas_q_${d.question.id}`.slice(0, 255),
      elements: [
        {
          type: 'checkboxes',
          action_id: assistantSlackActionIds.questionToggle,
          options: options.slice(0, 10).map(option => ({
            text: plain(option.label, 150),
            ...(option.description ? { description: plain(option.description, 150) } : {}),
            value: option.id
          }))
        }
      ]
    });
  }

  let controls: SlackBlock[] = d.question.multiSelect
    ? [
        button({
          text: 'Submit',
          actionId: assistantSlackActionIds.questionSubmit,
          value,
          style: 'primary'
        })
      ]
    : options.slice(0, 20).map(option =>
        button({
          text: option.label,
          actionId: `${assistantSlackActionIds.questionOption}:${option.id}`.slice(0, 255),
          value: { ...value, o: option.id }
        })
      );

  if (d.question.allowOther) {
    controls.push(
      button({ text: 'Other…', actionId: assistantSlackActionIds.questionOther, value })
    );
  }
  controls.push(
    button({ text: 'Skip', actionId: assistantSlackActionIds.questionSkip, value })
  );

  for (let i = 0; i < controls.length; i += 25)
    blocks.push(actions(controls.slice(i, i + 25)));

  if (d.actingAs) blocks.push(actingAsBlock(d.actingAs));

  return blocks;
};

export let replyFooterBlocks = (d: {
  assistantMessageId: string | null;
  slackConversationId: string;
  implicit: boolean;
  actingAs?: string | null;
  note?: string | null;
}): SlackBlock[] => {
  let blocks: SlackBlock[] = [];

  if (d.note) blocks.push(context(d.note));
  if (d.actingAs) blocks.push(actingAsBlock(d.actingAs));

  let elements: SlackBlock[] = [];
  if (d.assistantMessageId) {
    let value = { s: d.slackConversationId, m: d.assistantMessageId };
    elements.push({
      type: 'feedback_buttons',
      action_id: assistantSlackActionIds.feedback,
      positive_button: {
        text: plain('Good response'),
        accessibility_label: 'Mark this response as helpful',
        value: encodeActionValue({ ...value, r: 'positive' })
      },
      negative_button: {
        text: plain('Bad response'),
        accessibility_label: 'Mark this response as not helpful',
        value: encodeActionValue({ ...value, r: 'negative' })
      }
    });
  }

  if (elements.length) blocks.push({ type: 'context_actions', elements });

  if (d.implicit) {
    blocks.push(
      actions([
        button({
          text: 'Not for me',
          actionId: assistantSlackActionIds.notForMe,
          value: { s: d.slackConversationId, m: d.assistantMessageId ?? undefined }
        })
      ])
    );
  }

  return blocks;
};

export let placeholderBlocks = (d: {
  text: string;
  status: string | null;
  slackMessageId: string | null;
}): SlackBlock[] => [
  ...(d.text ? [markdownBlock(d.text)] : []),
  ...(d.status ? [context(`_${escapeMrkdwn(d.status)}_`)] : []),
  ...(d.slackMessageId
    ? [
        actions([
          button({
            text: 'Stop',
            actionId: assistantSlackActionIds.stop,
            value: { s: d.slackMessageId }
          })
        ])
      ]
    : [])
];

export let implicitNoticeBlocks = (d: { slackConversationId: string }): SlackBlock[] => [
  section(
    'I answered because your message looked like it was meant for me. Mention me to be sure I respond, or turn this off for yourself.'
  ),
  actions([
    button({
      text: "Don't answer without a mention",
      actionId: assistantSlackActionIds.implicitFollowUps,
      value: { s: d.slackConversationId, o: 'off' }
    }),
    button({
      text: 'Stop following this thread',
      actionId: assistantSlackActionIds.stopFollowing,
      value: { s: d.slackConversationId }
    })
  ])
];

export let questionOtherModal = (d: { title: string; metadata: string }) => ({
  type: 'modal',
  callback_id: assistantSlackViewIds.questionOther,
  private_metadata: d.metadata,
  title: plain('Your answer', 24),
  submit: plain('Send', 24),
  close: plain('Cancel', 24),
  blocks: [
    {
      type: 'input',
      block_id: 'answer',
      label: plain(d.title, 2000),
      element: {
        type: 'plain_text_input',
        action_id: 'value',
        multiline: true,
        max_length: 2000
      }
    }
  ]
});

export let feedbackReasons = [
  { value: 'incorrect', label: 'Incorrect' },
  { value: 'ignored_instructions', label: 'Ignored my instructions' },
  { value: 'missed_context', label: 'Missed context' },
  { value: 'too_long', label: 'Too long' },
  { value: 'too_slow', label: 'Too slow' }
] as const;

export let feedbackModal = (d: { metadata: string }) => ({
  type: 'modal',
  callback_id: assistantSlackViewIds.feedback,
  private_metadata: d.metadata,
  title: plain('Feedback', 24),
  submit: plain('Send', 24),
  close: plain('Cancel', 24),
  blocks: [
    {
      type: 'input',
      block_id: 'reasons',
      optional: true,
      label: plain('What went wrong?'),
      element: {
        type: 'checkboxes',
        action_id: 'value',
        options: feedbackReasons.map(reason => ({
          text: plain(reason.label),
          value: reason.value
        }))
      }
    },
    {
      type: 'input',
      block_id: 'comment',
      optional: true,
      label: plain('Anything else?'),
      element: {
        type: 'plain_text_input',
        action_id: 'value',
        multiline: true,
        max_length: 2000
      }
    }
  ]
});
