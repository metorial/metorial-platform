export let assistantSlackActionIds = {
  approve: 'pas_approve',
  approveConversation: 'pas_approve_conversation',
  approveAlways: 'pas_approve_always',
  deny: 'pas_deny',
  questionOption: 'pas_question_option',
  questionToggle: 'pas_question_toggle',
  questionSubmit: 'pas_question_submit',
  questionOther: 'pas_question_other',
  questionSkip: 'pas_question_skip',
  feedback: 'pas_feedback',
  stop: 'pas_stop',
  notForMe: 'pas_not_for_me',
  stopFollowing: 'pas_stop_following',
  implicitFollowUps: 'pas_implicit_follow_ups',
  startFresh: 'pas_start_fresh'
} as const;

export let assistantSlackViewIds = {
  questionOther: 'pas_view_question_other',
  feedback: 'pas_view_feedback'
} as const;
