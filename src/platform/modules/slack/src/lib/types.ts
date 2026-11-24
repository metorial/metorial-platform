export type SlackFile = {
  id: string;
  name?: string;
  title?: string;
  mimetype?: string;
  filetype?: string;
  size?: number;
  mode?: string;
  url_private_download?: string;
  url_private?: string;
};

export type SlackMessageEvent = {
  type: 'message';
  subtype?: string;
  channel: string;
  channel_type?: 'im' | 'channel' | 'group' | 'mpim' | 'app_home';
  user?: string;
  user_team?: string;
  bot_id?: string;
  app_id?: string;
  text?: string;
  ts: string;
  thread_ts?: string;
  files?: SlackFile[];
  edited?: unknown;
};

export type SlackAppMentionEvent = {
  type: 'app_mention';
  channel: string;
  user?: string;
  user_team?: string;
  bot_id?: string;
  text?: string;
  ts: string;
  thread_ts?: string;
  files?: SlackFile[];
  edited?: unknown;
};

export type SlackEvent =
  | SlackMessageEvent
  | SlackAppMentionEvent
  | { type: 'app_home_opened'; user: string; channel: string; tab?: string }
  | {
      type: 'agent_session_stopped';
      user?: string;
      channel?: string;
      channel_id?: string;
      thread_ts?: string;
      streaming_message_ts?: string;
    }
  | {
      type: 'agent_session_title_changed';
      user?: string;
      channel?: string;
      channel_id?: string;
      thread_ts?: string;
      title?: string;
    }
  | { type: 'user_change'; user: { id: string; team_id?: string; deleted?: boolean } }
  | { type: 'app_uninstalled' }
  | { type: 'tokens_revoked'; tokens: { oauth?: string[]; bot?: string[] } };

export type SlackEventEnvelope = {
  type: 'event_callback' | 'url_verification';
  challenge?: string;
  team_id: string;
  enterprise_id?: string;
  api_app_id?: string;
  event_id: string;
  event_time?: number;
  is_ext_shared_channel?: boolean;
  authorizations?: { team_id?: string; user_id?: string; is_bot?: boolean }[];
  event: SlackEvent;
};

export type SlackInteractionAction = {
  action_id: string;
  block_id?: string;
  value?: string;
  type: string;
  selected_options?: { value: string }[];
  selected_option?: { value: string };
};

export type SlackInteractionPayload = {
  type: 'block_actions' | 'view_submission' | 'view_closed' | string;
  team: { id: string; domain?: string };
  user: { id: string; team_id?: string; name?: string };
  api_app_id?: string;
  trigger_id?: string;
  response_url?: string;
  channel?: { id: string };
  container?: {
    type: string;
    message_ts?: string;
    channel_id?: string;
    thread_ts?: string;
    is_ephemeral?: boolean;
  };
  message?: { ts: string; thread_ts?: string; blocks?: unknown[] };
  actions?: SlackInteractionAction[];
  state?: { values: Record<string, Record<string, SlackInteractionAction>> };
  view?: {
    id: string;
    callback_id: string;
    private_metadata?: string;
    state?: { values: Record<string, Record<string, SlackViewValue>> };
  };
};

export type SlackViewValue = {
  type: string;
  value?: string | null;
  selected_options?: { value: string }[];
  selected_option?: { value: string } | null;
};

export type SlackCommandPayload = {
  command: string;
  text: string;
  team_id: string;
  enterprise_id?: string;
  user_id: string;
  channel_id: string;
  channel_name?: string;
  response_url: string;
  trigger_id: string;
};
