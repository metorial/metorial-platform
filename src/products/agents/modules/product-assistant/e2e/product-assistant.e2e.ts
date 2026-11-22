import { db, ID } from '@metorial/db';
import { firstPage, uniqueId, useOrganization } from '@metorial/e2e';
import { loadOrganizationFixture } from '@metorial/e2e/db';
import { resourceActorService } from '@metorial/module-resource-actor';
import { describe, expect, it } from 'vitest';
import {
  productAssistantConversationService,
  productAssistantFeedbackService,
  productAssistantMessageService,
  productAssistantQueueService,
  productAssistantRequestService,
  productAssistantService
} from '../src';
import { AgentRunState } from '../src/lib/run/state';
import type { State } from '../src/types';

let loadAssistantFixture = async (ids: Parameters<typeof loadOrganizationFixture>[0]) => {
  let fixture = await loadOrganizationFixture(ids);
  let actor = await resourceActorService.getOrEnsureOrganizationActor({
    project: fixture.project,
    organizationActor: fixture.actor
  });

  return { ...fixture, resourceActor: actor };
};

type AssistantFixture = Awaited<ReturnType<typeof loadAssistantFixture>>;

let createConversation = async (fixture: AssistantFixture) =>
  await productAssistantConversationService.createAssistantConversation({
    project: fixture.project,
    instance: fixture.instance,
    actor: fixture.resourceActor,
    input: { assistantId: 'test', title: uniqueId('conversation') }
  });

type Conversation = Awaited<ReturnType<typeof createConversation>>;

let scopeOf = (fixture: AssistantFixture, conversation: Conversation) => ({
  project: fixture.project,
  instance: fixture.instance,
  actor: fixture.resourceActor,
  conversation
});

let textMessage = (text: string) => ({ parts: [{ type: 'text' as const, text }] });

let questionState = () => {
  let runState = new AgentRunState();
  runState.pipe({
    type: 'tool.start',
    toolCallId: 'ask_1',
    toolName: 'askUser',
    input: {
      questions: [
        {
          title: 'Which environment?',
          options: [{ label: 'Staging' }, { label: 'Production' }]
        },
        { title: 'Anything else?' }
      ]
    },
    handoff: { title: 'Ask user' }
  });
  return runState.result().state;
};

let answerState = (text: string) => {
  let runState = new AgentRunState();
  runState.pipe({ type: 'text.delta', text });
  runState.pipe({ type: 'text.done', text });
  return runState.result().state;
};

let subagentState = () => {
  let runState = new AgentRunState();
  let path = [{ agent: 'worker', toolCallId: 'task_1' }];

  runState.pipe({
    type: 'tool.start',
    toolCallId: 'task_1',
    toolName: 'task',
    input: { agent: 'worker', prompt: 'Count the files' }
  });
  runState.pipeSubagent(path, {
    type: 'tool.start',
    toolCallId: 'inner_1',
    toolName: 'bash',
    input: { command: 'ls | wc -l' }
  });
  runState.pipeSubagent(path, {
    type: 'tool.done',
    toolCallId: 'inner_1',
    toolName: 'bash',
    output: { stdout: '3', stderr: '', exitCode: 0 }
  });
  runState.pipe({
    type: 'tool.done',
    toolCallId: 'task_1',
    toolName: 'task',
    output: '<task_result>\nThere are 3 files.\n</task_result>'
  });
  runState.pipe({ type: 'text.done', text: 'The worker found 3 files.' });

  return runState.result().state;
};

let seedTurn = async (d: {
  fixture: AssistantFixture;
  conversation: Conversation;
  prompt: string;
  requestStatus: 'pending' | 'waiting_for_user' | 'completed';
  assistant?: { status: 'waiting_for_user' | 'completed'; state: State };
}) => {
  let { conversation } = d;
  let model = await db.productAssistantModel.findFirstOrThrow({
    where: { slug: 'claude-sonnet-4-6' }
  });

  let userMessage = await db.productAssistantMessage.create({
    data: {
      id: await ID.generateId('productAssistantMessage'),
      type: 'user',
      assistantOid: conversation.assistantOid,
      assistantInstanceOid: conversation.assistantInstanceOid,
      parentMessageOid: conversation.rootMessage.oid,
      modelOid: model.oid,
      state: {
        items: [
          {
            id: uniqueId('item'),
            type: 'message',
            status: 'completed',
            message: { role: 'user', parts: textMessage(d.prompt).parts }
          }
        ]
      } as State,
      serialized: { b: 'ai-sdk-1', messages: [] }
    }
  });

  let request = await db.productAssistantRequest.create({
    data: {
      id: await ID.generateId('productAssistantRequest'),
      status: d.requestStatus,
      conversationOid: conversation.oid,
      assistantOid: conversation.assistantOid,
      assistantInstanceOid: conversation.assistantInstanceOid,
      modelOid: model.oid,
      messageOid: userMessage.oid,
      historySize: 100,
      resourceActorOid: d.fixture.resourceActor.oid
    }
  });

  await db.productAssistantMessage.update({
    where: { oid: userMessage.oid },
    data: { requestOid: request.oid }
  });
  await db.productAssistantConversationItem.create({
    data: {
      id: await ID.generateId('productAssistantConversationItem'),
      conversationOid: conversation.oid,
      messageOid: userMessage.oid
    }
  });

  let assistantMessage = d.assistant
    ? await db.productAssistantMessage.create({
        data: {
          id: await ID.generateId('productAssistantMessage'),
          type: 'assistant',
          status: d.assistant.status,
          requestOid: request.oid,
          assistantOid: conversation.assistantOid,
          assistantInstanceOid: conversation.assistantInstanceOid,
          parentMessageOid: userMessage.oid,
          modelOid: model.oid,
          state: d.assistant.state,
          serialized: { b: 'ai-sdk-1', messages: [] }
        }
      })
    : null;

  if (assistantMessage) {
    await db.productAssistantConversationItem.create({
      data: {
        id: await ID.generateId('productAssistantConversationItem'),
        conversationOid: conversation.oid,
        messageOid: assistantMessage.oid
      }
    });
  }

  return { userMessage, request, assistantMessage };
};

let userPrompts = async (conversation: Conversation) => {
  let messages = await db.productAssistantMessage.findMany({
    where: {
      type: 'user',
      conversations: { some: { conversationOid: conversation.oid } }
    },
    orderBy: { oid: 'asc' }
  });

  return messages.map(message => {
    let item = (message.state as State).items.find(item => item.type == 'message');
    let part = item?.type == 'message' ? item.message.parts[0] : undefined;
    return part?.type == 'text' ? part.text : '';
  });
};

describe('module-product-assistant', () => {
  let org = useOrganization();

  it('lists and resolves the system assistants with their models', async () => {
    let fixture = await loadAssistantFixture(org.ids);

    let assistants = await firstPage(
      await productAssistantService.list({ project: fixture.project })
    );
    expect(assistants.map(assistant => assistant.slug)).toEqual(
      expect.arrayContaining(['explorer', 'skills', 'test'])
    );

    let assistant = await productAssistantService.get({
      project: fixture.project,
      assistantId: 'test'
    });
    expect(assistant).toMatchObject({ slug: 'test', ownerType: 'metorial' });
    expect(assistant.defaultModel?.slug).toBe('claude-sonnet-4-6');
    expect(assistant.availableModels.map(model => model.slug)).toContain('claude-sonnet-4-6');

    let instance = await productAssistantService.getOrCreateAssistantInstance({
      assistant,
      project: fixture.project
    });
    let again = await productAssistantService.getOrCreateAssistantInstance({
      assistant,
      project: fixture.project
    });
    expect(again.id).toBe(instance.id);

    await expect(
      productAssistantService.get({
        project: fixture.project,
        assistantId: uniqueId('missing')
      })
    ).rejects.toThrow();
  });

  it('creates, reads and renames a conversation scoped to its participants', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let title = uniqueId('conversation');

    let conversation = await productAssistantConversationService.createAssistantConversation({
      project: fixture.project,
      instance: fixture.instance,
      actor: fixture.resourceActor,
      input: { assistantId: 'test', title }
    });
    expect(conversation).toMatchObject({ title, projectOid: fixture.project.oid });
    expect(conversation.availableAssistant.slug).toBe('test');

    let fetched = await productAssistantConversationService.getAssistantConversationById({
      project: fixture.project,
      instance: fixture.instance,
      actor: fixture.resourceActor,
      conversationId: conversation.id
    });
    expect(fetched.assistantConversationParticipants.map(p => p.resourceActorOid)).toEqual([
      fixture.resourceActor.oid
    ]);

    let conversations = await firstPage(
      await productAssistantConversationService.listAssistantConversations({
        project: fixture.project,
        instance: fixture.instance,
        actor: fixture.resourceActor,
        assistantIds: ['test']
      })
    );
    expect(conversations.map(item => item.id)).toContain(conversation.id);

    let messages = await firstPage(
      await productAssistantMessageService.listAssistantMessages({
        project: fixture.project,
        instance: fixture.instance,
        actor: fixture.resourceActor,
        conversation
      })
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]!.message).toMatchObject({
      type: 'root',
      id: conversation.rootMessage.id
    });

    let rootMessage = await productAssistantMessageService.getAssistantMessageById({
      project: fixture.project,
      instance: fixture.instance,
      actor: fixture.resourceActor,
      conversation,
      messageId: conversation.rootMessage.id
    });
    expect(rootMessage.message.request?.status).toBe('completed');

    let renamed = await productAssistantConversationService.updateAssistantConversation({
      project: fixture.project,
      instance: fixture.instance,
      actor: fixture.resourceActor,
      conversation,
      input: { title: `${title}-renamed` }
    });
    expect(renamed.title).toBe(`${title}-renamed`);

    let outsider = await resourceActorService.upsertActor({
      project: fixture.project,
      input: { identifier: uniqueId('e2e-outsider'), name: 'E2E Outsider' }
    });

    await expect(
      productAssistantConversationService.getAssistantConversationById({
        project: fixture.project,
        instance: fixture.instance,
        actor: outsider,
        conversationId: conversation.id
      })
    ).rejects.toThrow();

    let outsiderConversations = await firstPage(
      await productAssistantConversationService.listAssistantConversations({
        project: fixture.project,
        instance: fixture.instance,
        actor: outsider
      })
    );
    expect(outsiderConversations.map(item => item.id)).not.toContain(conversation.id);
  });

  it('answers a pending question and resumes the run', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let seeded = await seedTurn({
      fixture,
      conversation,
      prompt: 'Deploy it',
      requestStatus: 'waiting_for_user',
      assistant: { status: 'waiting_for_user', state: questionState() }
    });
    let scope = scopeOf(fixture, conversation);

    await expect(
      productAssistantRequestService.answerAssistantQuestions({
        ...scope,
        input: {
          messageId: seeded.assistantMessage!.id,
          answers: { q1: { optionIds: ['q1_o1', 'q1_o2'] } }
        }
      })
    ).rejects.toThrow(/single option/);

    let answered = await productAssistantRequestService.answerAssistantQuestions({
      ...scope,
      input: {
        messageId: seeded.assistantMessage!.id,
        answers: { q1: { optionIds: ['q1_o2'] }, q2: { skipped: true } }
      }
    });

    expect(answered.message.status).toBe('pending');
    expect(answered.message.request?.status).toBe('pending');
    expect((answered.message.state as State).items[0]).toMatchObject({
      type: 'question',
      status: 'completed'
    });
  });

  it('dismisses a pending question when a queued message is sent now', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let seeded = await seedTurn({
      fixture,
      conversation,
      prompt: 'Deploy it',
      requestStatus: 'waiting_for_user',
      assistant: { status: 'waiting_for_user', state: questionState() }
    });
    let scope = scopeOf(fixture, conversation);

    let queued = await productAssistantQueueService.createQueuedMessage({
      ...scope,
      input: { message: textMessage('Do something else instead') }
    });
    expect(
      (await productAssistantQueueService.listQueuedMessages(scope)).map(item => item.id)
    ).toEqual([queued.id]);

    await productAssistantQueueService.sendQueuedMessageNow({
      ...scope,
      queuedMessageId: queued.id
    });

    let dismissed = await db.productAssistantMessage.findUniqueOrThrow({
      where: { oid: seeded.assistantMessage!.oid },
      include: { request: true }
    });
    expect(dismissed.status).toBe('cancelled');
    expect(dismissed.request?.status).toBe('cancelled');
    expect(dismissed.state.items[0]).toMatchObject({
      type: 'question',
      status: 'cancelled',
      dismissed: true
    });

    expect(await productAssistantQueueService.listQueuedMessages(scope)).toHaveLength(0);
    expect(await userPrompts(conversation)).toEqual([
      'Deploy it',
      'Do something else instead'
    ]);
  });

  it('cancels a running request and records a cancelled reply', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let seeded = await seedTurn({
      fixture,
      conversation,
      prompt: 'Count to a million',
      requestStatus: 'pending'
    });
    let scope = scopeOf(fixture, conversation);

    await expect(
      productAssistantRequestService.createAssistantRequest({
        ...scope,
        input: { message: textMessage('Hurry up') }
      })
    ).rejects.toThrow(/Queue your message/);

    await productAssistantRequestService.cancelAssistantRequest({
      ...scope,
      input: { messageId: seeded.userMessage.id }
    });

    let request = await db.productAssistantRequest.findUniqueOrThrow({
      where: { oid: seeded.request.oid }
    });
    expect(request.status).toBe('cancelled');

    let reply = await db.productAssistantMessage.findFirstOrThrow({
      where: { requestOid: seeded.request.oid, type: 'assistant' }
    });
    expect(reply.status).toBe('cancelled');

    await productAssistantRequestService.cancelAssistantRequest({
      ...scope,
      input: { messageId: seeded.userMessage.id }
    });
    expect(
      await db.productAssistantRequest.findUniqueOrThrow({
        where: { oid: seeded.request.oid }
      })
    ).toMatchObject({ status: 'cancelled' });
  });

  it('drains queued messages in order once the active request ends', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let seeded = await seedTurn({
      fixture,
      conversation,
      prompt: 'First',
      requestStatus: 'pending'
    });
    let scope = scopeOf(fixture, conversation);

    let second = await productAssistantQueueService.createQueuedMessage({
      ...scope,
      input: { message: textMessage('Second') }
    });
    let third = await productAssistantQueueService.createQueuedMessage({
      ...scope,
      input: { message: textMessage('Third') }
    });
    expect(
      (await productAssistantQueueService.listQueuedMessages(scope)).map(item => item.id)
    ).toEqual([second.id, third.id]);
    expect(await userPrompts(conversation)).toEqual(['First']);

    await productAssistantRequestService.cancelAssistantRequest({
      ...scope,
      input: { messageId: seeded.userMessage.id }
    });

    let prompts = await userPrompts(conversation);
    expect(prompts.slice(0, 2)).toEqual(['First', 'Second']);
    expect(prompts.slice(2)).toEqual(prompts.length > 2 ? ['Third'] : []);

    let remaining = await productAssistantQueueService.listQueuedMessages(scope);
    expect(remaining.map(item => item.id)).not.toContain(second.id);
  });

  it('regenerates a reply as a new request on the same user message', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let seeded = await seedTurn({
      fixture,
      conversation,
      prompt: 'Summarize',
      requestStatus: 'completed',
      assistant: { status: 'completed', state: answerState('Here is a summary.') }
    });
    let scope = scopeOf(fixture, conversation);

    await expect(
      productAssistantRequestService.regenerateAssistantMessage({
        ...scope,
        input: { messageId: seeded.userMessage.id }
      })
    ).rejects.toThrow(/Only assistant replies/);

    let regenerated = await productAssistantRequestService.regenerateAssistantMessage({
      ...scope,
      input: { messageId: seeded.assistantMessage!.id }
    });

    expect(regenerated.item.message.id).toBe(seeded.userMessage.id);
    expect(regenerated.request.messageOid).toBe(seeded.userMessage.oid);
    expect(regenerated.request.id).not.toBe(seeded.request.id);

    let requests = await db.productAssistantRequest.findMany({
      where: { messageOid: seeded.userMessage.oid },
      orderBy: { oid: 'asc' }
    });
    expect(requests.map(request => request.id)).toEqual([
      seeded.request.id,
      regenerated.request.id
    ]);
  });

  it('persists subagent runs with their nested steps and result', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let seeded = await seedTurn({
      fixture,
      conversation,
      prompt: 'How many files are there?',
      requestStatus: 'completed',
      assistant: { status: 'completed', state: subagentState() }
    });

    let item = await productAssistantMessageService.getAssistantMessageById({
      ...scopeOf(fixture, conversation),
      messageId: seeded.assistantMessage!.id
    });
    let [subagent, reply] = (item.message.state as State).items;

    expect(reply?.type).toBe('message');
    expect(subagent).toMatchObject({
      type: 'subagent',
      status: 'completed',
      agent: { name: 'worker' },
      task: 'Count the files',
      result: 'There are 3 files.'
    });
    expect(subagent?.type == 'subagent' && subagent.items).toMatchObject([
      { type: 'shell', status: 'completed', command: 'ls | wc -l', stdout: '3' }
    ]);
  });

  it('records, updates, lists and deletes feedback on a reply', async () => {
    let fixture = await loadAssistantFixture(org.ids);
    let conversation = await createConversation(fixture);
    let seeded = await seedTurn({
      fixture,
      conversation,
      prompt: 'Summarize',
      requestStatus: 'completed',
      assistant: { status: 'completed', state: answerState('Here is a summary.') }
    });
    let scope = { ...scopeOf(fixture, conversation), auditScope: fixture.auditScope };
    let messageId = seeded.assistantMessage!.id;

    await expect(
      productAssistantFeedbackService.setFeedback({
        ...scope,
        input: { messageId: seeded.userMessage.id, rating: 'positive' }
      })
    ).rejects.toThrow(/assistant replies/);

    let negative = await productAssistantFeedbackService.setFeedback({
      ...scope,
      input: {
        messageId,
        rating: 'negative',
        reasons: ['incorrect', 'incorrect', 'too_long'],
        comment: '  Wrong numbers  '
      }
    });
    expect(negative).toMatchObject({
      rating: 'negative',
      reasons: ['incorrect', 'too_long'],
      comment: 'Wrong numbers'
    });

    let positive = await productAssistantFeedbackService.setFeedback({
      ...scope,
      input: { messageId, rating: 'positive', reasons: ['incorrect'] }
    });
    expect(positive.id).toBe(negative.id);
    expect(positive).toMatchObject({ rating: 'positive', reasons: [], comment: null });

    let listed = await productAssistantFeedbackService.listFeedback({
      organizationId: org.ids.organizationId,
      rating: 'positive'
    });
    expect(listed.items.map(item => item.id)).toContain(positive.id);

    let detail = await productAssistantFeedbackService.getFeedback({
      feedbackId: positive.id
    });
    expect(detail.message.id).toBe(messageId);
    expect(detail.conversation.project.organization.id).toBe(org.ids.organizationId);

    let stats = await productAssistantFeedbackService.getFeedbackStats({
      organizationId: org.ids.organizationId
    });
    expect(stats.positive).toBeGreaterThanOrEqual(1);
    expect(stats.byAssistant.map(bucket => bucket.assistant.slug)).toContain('test');

    await productAssistantFeedbackService.deleteFeedback({ ...scope, input: { messageId } });
    expect(
      await db.productAssistantMessageFeedback.findUnique({ where: { id: positive.id } })
    ).toBeNull();
  });
});
