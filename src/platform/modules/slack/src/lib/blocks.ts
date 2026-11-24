import { encodeActionValue, slackActionIds, type SlackActionValue } from './actions';

export type SlackBlock = Record<string, unknown>;

let MARKDOWN_BLOCK_MAX = 11_500;
let SECTION_TEXT_MAX = 2900;
let BUTTON_TEXT_MAX = 75;

let truncate = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

export let escapeMrkdwn = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

let plain = (text: string, max = BUTTON_TEXT_MAX) => ({
  type: 'plain_text',
  text: truncate(text, max),
  emoji: true
});

let section = (text: string): SlackBlock => ({
  type: 'section',
  text: { type: 'mrkdwn', text: truncate(text, SECTION_TEXT_MAX) }
});

let context = (text: string): SlackBlock => ({
  type: 'context',
  elements: [{ type: 'mrkdwn', text: truncate(text, SECTION_TEXT_MAX) }]
});

let button = (d: {
  text: string;
  actionId: string;
  value?: Omit<SlackActionValue, 'c'>;
  cell?: string;
  url?: string;
  style?: 'primary' | 'danger';
  confirm?: { title: string; text: string; confirm: string };
}): SlackBlock => ({
  type: 'button',
  text: plain(d.text),
  action_id: d.actionId,
  ...(d.value ? { value: encodeActionValue(d.value, d.cell) } : {}),
  ...(d.url ? { url: d.url } : {}),
  ...(d.style ? { style: d.style } : {}),
  ...(d.confirm
    ? {
        confirm: {
          title: plain(d.confirm.title, 100),
          text: { type: 'mrkdwn', text: d.confirm.text },
          confirm: plain(d.confirm.confirm, 30),
          deny: plain('Cancel', 30),
          ...(d.style == 'danger' ? { style: 'danger' } : {})
        }
      }
    : {})
});

let actions = (elements: SlackBlock[], blockId?: string): SlackBlock => ({
  type: 'actions',
  ...(blockId ? { block_id: blockId } : {}),
  elements
});

export let slackBlockKit = { plain, section, context, button, actions, truncate };

export let markdownBlock = (text: string): SlackBlock => ({
  type: 'markdown',
  text: truncate(text, MARKDOWN_BLOCK_MAX)
});

export let actingAsBlock = (label: string) => context(`Acting as *${escapeMrkdwn(label)}*`);

export let connectPromptBlocks = (d: { url: string; text: string }): SlackBlock[] => [
  section(d.text),
  actions([
    button({
      text: 'Connect your Metorial account',
      actionId: slackActionIds.connect,
      url: d.url,
      style: 'primary'
    })
  ])
];

export let noticeBlocks = (d: {
  text: string;
  link?: { text: string; url: string };
}): SlackBlock[] => [
  section(d.text),
  ...(d.link
    ? [
        actions([
          button({ text: d.link.text, actionId: slackActionIds.openLink, url: d.link.url })
        ])
      ]
    : [])
];

let NOTIFICATION_ACTIONS_MAX = 5;

export let notificationBlocks = (d: {
  title: string;
  message: string;
  actions?: { text: string; url: string; primary?: boolean }[];
  footer?: string;
}): SlackBlock[] => {
  let buttons = (d.actions ?? []).slice(0, NOTIFICATION_ACTIONS_MAX);

  return [
    section(`*${escapeMrkdwn(d.title)}*`),
    ...(d.message.trim() ? [markdownBlock(d.message)] : []),
    ...(buttons.length
      ? [
          actions(
            buttons.map(action =>
              button({
                text: action.text,
                actionId: slackActionIds.openLink,
                url: action.url,
                ...(action.primary ? { style: 'primary' as const } : {})
              })
            )
          )
        ]
      : []),
    ...(d.footer ? [context(escapeMrkdwn(d.footer))] : [])
  ];
};

export type PickerLink = {
  id: string;
  cell: string;
  label: string;
  selected: boolean;
};

export let linkPickerBlocks = (d: {
  links: PickerLink[];
  connectUrl: string;
  replay?: string;
}): SlackBlock[] => [
  section(
    d.replay
      ? 'You have more than one Metorial account connected. Which one should answer?'
      : 'Choose which Metorial account acts for you when you message Metorial in Slack.'
  ),
  ...d.links.flatMap(link => [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `${link.selected ? '✓ ' : ''}*${escapeMrkdwn(link.label)}*`
      },
      accessory: button({
        text: link.selected ? 'Selected' : 'Use this account',
        actionId: slackActionIds.selectLink,
        value: { l: link.id, ...(d.replay ? { r: d.replay } : {}) },
        cell: link.cell,
        ...(link.selected ? {} : { style: 'primary' as const })
      })
    } satisfies SlackBlock
  ]),
  actions([
    button({
      text: 'Connect another account',
      actionId: slackActionIds.connect,
      url: d.connectUrl
    })
  ])
];

export let resolvedBlocks = (text: string): SlackBlock[] => [context(text)];

export let linkedConfirmationBlocks = (d: {
  label: string;
  replay?: string | null;
}): SlackBlock[] => [
  section(`You're connected as *${escapeMrkdwn(d.label)}*. Message me here any time.`),
  ...(d.replay
    ? [
        actions([
          button({
            text: 'Answer my earlier message',
            actionId: slackActionIds.answerEarlier,
            value: { r: d.replay },
            style: 'primary'
          })
        ])
      ]
    : [])
];

export type HomeLink = {
  id: string;
  cell: string;
  label: string;
  selected: boolean;
  notes: string[];
  actions: SlackBlock[];
};

export let appHomeView = (d: {
  intros: string[];
  links: HomeLink[];
  connectUrl: string;
  availability: string | null;
  footerActions: SlackBlock[];
}) => {
  let blocks: SlackBlock[] = [
    { type: 'header', text: plain('Metorial', 150) },
    ...d.intros.map(intro => section(intro))
  ];

  if (d.availability) blocks.push(context(d.availability));

  blocks.push({ type: 'divider' });

  if (!d.links.length) {
    blocks.push(section('You have not connected a Metorial account yet.'));
  }

  for (let link of d.links) {
    let value = { l: link.id };

    blocks.push(
      section(
        [
          `${link.selected ? '✓ ' : ''}*${escapeMrkdwn(link.label)}*`,
          ...link.notes.map(note => `_${note}_`)
        ].join('\n')
      )
    );

    blocks.push(
      actions([
        ...(link.selected
          ? []
          : [
              button({
                text: 'Use this account',
                actionId: slackActionIds.selectLink,
                value,
                cell: link.cell
              })
            ]),
        ...link.actions,
        button({
          text: 'Disconnect',
          actionId: slackActionIds.disconnectLink,
          value,
          cell: link.cell,
          style: 'danger',
          confirm: {
            title: 'Disconnect this account?',
            text: `Metorial will stop acting as *${escapeMrkdwn(link.label)}* in Slack.`,
            confirm: 'Disconnect'
          }
        })
      ])
    );
  }

  blocks.push(
    actions([
      button({
        text: d.links.length ? 'Connect another account' : 'Connect your Metorial account',
        actionId: slackActionIds.connect,
        url: d.connectUrl,
        ...(d.links.length ? {} : { style: 'primary' as const })
      }),
      ...d.footerActions
    ])
  );

  return { type: 'home', blocks };
};
