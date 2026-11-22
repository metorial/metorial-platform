import { badRequestError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { Instance, Project, ResourceActor } from '@metorial/db';
import type { State, ToolApprovalState } from '../types';
import { productAssistantActorPreferenceService } from './actorPreference';
import type { ProductAssistantConversationWithAssistant } from './conversation';
import { productAssistantConversationService } from './conversation';
import type { ProductAssistantConversationItemWithMessage } from './message';
import { productAssistantMessageService } from './message';
import { productAssistantRequestService } from './request';

export type ProductAssistantApprovalRemember = 'conversation' | 'always';

let openApprovalsByToolCallId = (state: State) => {
  let approvals = new Map<string, ToolApprovalState>();

  for (let item of state.items) {
    if (item.type != 'tool') continue;

    for (let call of item.calls) {
      if (call.status == 'waiting_for_user' && call.approval && !call.approval.decision) {
        approvals.set(call.id, call.approval);
      }
    }
  }

  return approvals;
};

class ProductAssistantApprovalServiceImpl {
  async respond(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversationWithAssistant;
    item: ProductAssistantConversationItemWithMessage;
    input: {
      responses: Array<{
        toolCallId: string;
        decision: 'approve' | 'deny';
        reason?: string;
      }>;
      remember?: ProductAssistantApprovalRemember;
    };
    auditScope: AuditScope;
  }) {
    if (!d.input.responses.length) {
      throw new ServiceError(
        badRequestError({ message: 'At least one approval response is required.' })
      );
    }

    let openApprovals = openApprovalsByToolCallId(d.item.message.state as State);
    for (let response of d.input.responses) {
      if (!openApprovals.has(response.toolCallId)) {
        throw new ServiceError(
          badRequestError({
            message: `Tool call ${response.toolCallId} is not waiting for approval.`
          })
        );
      }
    }

    let approvesWrite = d.input.responses.some(
      response =>
        response.decision == 'approve' &&
        openApprovals.get(response.toolCallId)?.effect == 'write'
    );

    if (d.input.remember && approvesWrite) {
      if (d.input.remember == 'conversation') {
        await productAssistantConversationService.setWriteApprovalGrant({
          conversation: d.conversation,
          grant: 'allow_all'
        });
      } else {
        await productAssistantActorPreferenceService.update({
          assistant: d.conversation.assistant,
          actor: d.actor,
          writeApproval: 'allow_all',
          auditScope: d.auditScope
        });
      }
    }

    await productAssistantRequestService.respondToApprovals({
      conversation: d.conversation,
      message: d.item.message,
      actor: d.actor,
      responses: d.input.responses,
      project: d.project,
      instance: d.instance
    });

    return await productAssistantMessageService.getAssistantMessageById({
      project: d.project,
      instance: d.instance,
      actor: d.actor,
      conversation: d.conversation,
      messageId: d.item.message.id
    });
  }
}

export let productAssistantApprovalService = Service.create(
  'productAssistantApprovalService',
  () => new ProductAssistantApprovalServiceImpl()
).build();
