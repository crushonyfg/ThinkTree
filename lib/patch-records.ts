import type { PatchOperation, PatchProposal } from "@prisma/client";
import type {
  PatchActionType,
  PatchEntityType,
  PatchProposalDetail,
  PatchProposalStatus,
  PatchProposalSummary,
  PatchSourceType
} from "@/lib/types";

export function normalizePatchStatus(value: string | null | undefined): PatchProposalStatus {
  if (value === "applied" || value === "rejected") {
    return value;
  }
  return "pending_review";
}

export function normalizePatchSourceType(value: string | null | undefined): PatchSourceType {
  if (value === "session" || value === "tooling") {
    return value;
  }
  return "manual";
}

export function normalizePatchEntityType(value: string | null | undefined): PatchEntityType {
  if (value === "block" || value === "graph_edge" || value === "evidence" || value === "evidence_link") {
    return value;
  }
  return "node";
}

export function normalizePatchActionType(value: string | null | undefined): PatchActionType {
  if (value === "update" || value === "delete" || value === "attach" || value === "detach") {
    return value;
  }
  return "create";
}

function parsePatchPayload(payload: string) {
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return payload;
  }
}

export function serializePatchProposalSummary(
  proposal: PatchProposal & {
    _count?: {
      operations: number;
    };
    operations?: PatchOperation[];
  }
): PatchProposalSummary {
  return {
    id: proposal.id,
    projectId: proposal.projectId,
    title: proposal.title,
    summary: proposal.summary,
    status: normalizePatchStatus(proposal.status),
    sourceType: normalizePatchSourceType(proposal.sourceType),
    sourceSessionId: proposal.sourceSessionId,
    sourceEvidenceId: proposal.sourceEvidenceId,
    createdAt: proposal.createdAt.toISOString(),
    updatedAt: proposal.updatedAt.toISOString(),
    operationCount: proposal._count?.operations ?? proposal.operations?.length ?? 0
  };
}

export function serializePatchOperation(operation: PatchOperation) {
  return {
    id: operation.id,
    proposalId: operation.proposalId,
    order: operation.order,
    entityType: normalizePatchEntityType(operation.entityType),
    actionType: normalizePatchActionType(operation.actionType),
    targetId: operation.targetId,
    payload: parsePatchPayload(operation.payload),
    createdAt: operation.createdAt.toISOString(),
    updatedAt: operation.updatedAt.toISOString()
  };
}

export function serializePatchProposalDetail(
  proposal: PatchProposal & {
    operations: PatchOperation[];
  }
): PatchProposalDetail {
  return {
    ...serializePatchProposalSummary({
      ...proposal,
      _count: { operations: proposal.operations.length }
    }),
    operations: proposal.operations
      .slice()
      .sort((left, right) => left.order - right.order || left.createdAt.getTime() - right.createdAt.getTime())
      .map(serializePatchOperation)
  };
}
