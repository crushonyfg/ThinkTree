import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { clampIndex, ensureValidNodeMove } from "@/lib/tree";
import {
  inferEvidenceStorageMode,
  normalizeEvidenceKind,
  normalizeEvidenceLinkRole
} from "@/lib/evidence-records";
import {
  normalizePatchActionType,
  normalizePatchEntityType,
  normalizePatchStatus
} from "@/lib/patch-records";

function parsePayload(payload: string) {
  try {
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    throw new Error("Patch operation payload must be valid JSON.");
  }
}

function getString(value: unknown) {
  return typeof value === "string" ? value : null;
}

function getOptionalString(value: unknown) {
  if (value === null) {
    return null;
  }
  return typeof value === "string" ? value : undefined;
}

function getNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function normalizeDimension(value: number | undefined | null, fallback: number | null, min: number, max: number) {
  if (value === undefined) {
    return fallback;
  }
  if (value === null) {
    return null;
  }
  return Math.min(Math.max(value, min), max);
}

function normalizeShape(value: unknown, fallback: string) {
  return value === "square" || value === "pill" ? value : value === undefined ? fallback : "rounded";
}

function normalizeDirection(value: unknown) {
  return value === "forward" ? "forward" : "bidirectional";
}

async function reindexSiblings(tx: Prisma.TransactionClient, projectId: string, parentId: string | null) {
  const siblings = await tx.node.findMany({
    where: { projectId, parentId },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: { id: true }
  });

  await Promise.all(
    siblings.map((sibling, index) =>
      tx.node.update({
        where: { id: sibling.id },
        data: { order: index }
      })
    )
  );
}

async function ensureNodeBelongsToProject(tx: Prisma.TransactionClient, projectId: string, nodeId: string) {
  const node = await tx.node.findUnique({
    where: { id: nodeId },
    select: { id: true, projectId: true, parentId: true, order: true, title: true, summary: true, x: true, y: true, graphWidth: true, graphHeight: true, graphShape: true }
  });

  if (!node || node.projectId !== projectId) {
    throw new Error(`Node ${nodeId} does not belong to this project.`);
  }

  return node;
}

async function ensureEvidenceBelongsToProject(tx: Prisma.TransactionClient, projectId: string, evidenceId: string) {
  const evidence = await tx.evidence.findUnique({
    where: { id: evidenceId },
    select: {
      id: true,
      projectId: true,
      title: true,
      kind: true,
      storageMode: true,
      content: true,
      sourcePath: true,
      sourceUrl: true,
      mimeType: true,
      metadata: true,
      managedPath: true,
      originalFilename: true,
      fileSizeBytes: true,
      x: true,
      y: true
    }
  });

  if (!evidence || evidence.projectId !== projectId) {
    throw new Error(`Evidence ${evidenceId} does not belong to this project.`);
  }

  return evidence;
}

async function applyNodeCreate(tx: Prisma.TransactionClient, projectId: string, payload: Record<string, unknown>) {
  const parentId = getOptionalString(payload.parentId) ?? null;
  if (parentId) {
    await ensureNodeBelongsToProject(tx, projectId, parentId);
  }

  const siblingCount = await tx.node.count({
    where: { projectId, parentId }
  });
  const insertIndex = clampIndex(getNumber(payload.order) ?? siblingCount, siblingCount);

  const blocks = Array.isArray(payload.blocks)
    ? payload.blocks
        .map((block) => {
          if (!block || typeof block !== "object") {
            return null;
          }
          return {
            content: getString(block.content) ?? "",
            source: getString(block.source) ?? "patch"
          };
        })
        .filter((block): block is { content: string; source: string } => Boolean(block))
    : [];

  await tx.node.updateMany({
    where: { projectId, parentId, order: { gte: insertIndex } },
    data: { order: { increment: 1 } }
  });

  await tx.node.create({
    data: {
      projectId,
      parentId,
      title: getString(payload.title)?.trim() || "New Node",
      order: insertIndex,
      x: getNumber(payload.x) ?? null,
      y: getNumber(payload.y) ?? null,
      graphWidth: normalizeDimension(getNumber(payload.graphWidth), null, 180, 420),
      graphHeight: normalizeDimension(getNumber(payload.graphHeight), null, 96, 220),
      graphShape: normalizeShape(payload.graphShape, "rounded"),
      blocks: {
        create: blocks.length ? blocks : [{ content: "", source: "patch" }]
      }
    }
  });
}

async function applyNodeUpdate(
  tx: Prisma.TransactionClient,
  projectId: string,
  targetId: string,
  payload: Record<string, unknown>
) {
  const currentNode = await ensureNodeBelongsToProject(tx, projectId, targetId);
  const nextParentId = payload.parentId === undefined ? currentNode.parentId : getOptionalString(payload.parentId) ?? null;

  if (nextParentId) {
    await ensureNodeBelongsToProject(tx, projectId, nextParentId);
  }

  if (nextParentId !== currentNode.parentId) {
    const allNodes = await tx.node.findMany({
      where: { projectId },
      select: { id: true, parentId: true }
    });

    const moveCheck = ensureValidNodeMove(allNodes, targetId, nextParentId);
    if (!moveCheck.ok) {
      throw new Error(moveCheck.message);
    }
  }

  const nextTitle = getString(payload.title)?.trim() || currentNode.title;
  const nextSummary = payload.summary === undefined ? currentNode.summary : getOptionalString(payload.summary) ?? null;
  const nextX = payload.x === undefined ? currentNode.x : getNumber(payload.x) ?? null;
  const nextY = payload.y === undefined ? currentNode.y : getNumber(payload.y) ?? null;
  const nextGraphWidth = normalizeDimension(getNumber(payload.graphWidth), currentNode.graphWidth, 180, 420);
  const nextGraphHeight = normalizeDimension(getNumber(payload.graphHeight), currentNode.graphHeight, 96, 220);
  const nextGraphShape = normalizeShape(payload.graphShape, currentNode.graphShape);
  const moveRequested = payload.parentId !== undefined || typeof payload.order === "number";

  if (!moveRequested) {
    await tx.node.update({
      where: { id: targetId },
      data: {
        title: nextTitle,
        x: nextX,
        y: nextY,
        graphWidth: nextGraphWidth,
        graphHeight: nextGraphHeight,
        graphShape: nextGraphShape,
        manualEditedAt: new Date()
      }
    });
    return;
  }

  const destinationSiblings = await tx.node.findMany({
    where: {
      projectId,
      parentId: nextParentId,
      NOT: { id: targetId }
    },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: { id: true }
  });

  const destinationIds = destinationSiblings.map((sibling) => sibling.id);
  const insertIndex = clampIndex(getNumber(payload.order) ?? destinationIds.length, destinationIds.length);
  destinationIds.splice(insertIndex, 0, targetId);

  if (currentNode.parentId !== nextParentId) {
    await reindexSiblings(tx, projectId, currentNode.parentId);
  }

  await Promise.all(
    destinationIds.map((id, index) =>
      tx.node.update({
        where: { id },
        data:
          id === targetId
            ? {
                parentId: nextParentId,
                order: index,
                title: nextTitle,
                x: nextX,
                y: nextY,
                graphWidth: nextGraphWidth,
                graphHeight: nextGraphHeight,
                graphShape: nextGraphShape,
                manualEditedAt: new Date()
              }
            : { order: index }
      })
    )
  );
}

async function applyNodeDelete(tx: Prisma.TransactionClient, projectId: string, targetId: string) {
  const node = await ensureNodeBelongsToProject(tx, projectId, targetId);
  await tx.node.delete({ where: { id: targetId } });
  await reindexSiblings(tx, projectId, node.parentId);
}

async function applyBlockCreate(tx: Prisma.TransactionClient, projectId: string, payload: Record<string, unknown>) {
  const nodeId = getString(payload.nodeId);
  if (!nodeId) {
    throw new Error("Block create requires nodeId.");
  }
  await ensureNodeBelongsToProject(tx, projectId, nodeId);
  await tx.block.create({
    data: {
      nodeId,
      content: getString(payload.content) ?? "",
      source: getString(payload.source) ?? "patch"
    }
  });
  await tx.node.update({ where: { id: nodeId }, data: { manualEditedAt: new Date() } });
}

async function applyBlockUpdate(tx: Prisma.TransactionClient, projectId: string, targetId: string, payload: Record<string, unknown>) {
  const block = await tx.block.findUnique({
    where: { id: targetId },
    select: { id: true, nodeId: true, node: { select: { projectId: true } } }
  });
  if (!block || block.node.projectId !== projectId) {
    throw new Error(`Block ${targetId} does not belong to this project.`);
  }
  await tx.block.update({
    where: { id: targetId },
    data: {
      content: payload.content === undefined ? undefined : getString(payload.content) ?? "",
      source: payload.source === undefined ? undefined : getString(payload.source) ?? "patch"
    }
  });
  await tx.node.update({ where: { id: block.nodeId }, data: { manualEditedAt: new Date() } });
}

async function applyBlockDelete(tx: Prisma.TransactionClient, projectId: string, targetId: string) {
  const block = await tx.block.findUnique({
    where: { id: targetId },
    select: { id: true, nodeId: true, node: { select: { projectId: true } } }
  });
  if (!block || block.node.projectId !== projectId) {
    throw new Error(`Block ${targetId} does not belong to this project.`);
  }
  await tx.block.delete({ where: { id: targetId } });
  await tx.node.update({ where: { id: block.nodeId }, data: { manualEditedAt: new Date() } });
}

async function applyGraphEdgeCreate(tx: Prisma.TransactionClient, projectId: string, payload: Record<string, unknown>) {
  const sourceNodeId = getString(payload.sourceNodeId);
  const targetNodeId = getString(payload.targetNodeId);
  if (!sourceNodeId || !targetNodeId) {
    throw new Error("Graph edge create requires sourceNodeId and targetNodeId.");
  }
  await ensureNodeBelongsToProject(tx, projectId, sourceNodeId);
  await ensureNodeBelongsToProject(tx, projectId, targetNodeId);
  await tx.graphEdge.create({
    data: {
      projectId,
      sourceNodeId,
      targetNodeId,
      relationType: getString(payload.relationType) ?? "related",
      direction: normalizeDirection(payload.direction),
      label: getOptionalString(payload.label) ?? null
    }
  });
}

async function applyGraphEdgeUpdate(tx: Prisma.TransactionClient, projectId: string, targetId: string, payload: Record<string, unknown>) {
  const edge = await tx.graphEdge.findUnique({ where: { id: targetId }, select: { id: true, projectId: true } });
  if (!edge || edge.projectId !== projectId) {
    throw new Error(`Graph edge ${targetId} does not belong to this project.`);
  }
  await tx.graphEdge.update({
    where: { id: targetId },
    data: {
      relationType: payload.relationType === undefined ? undefined : getString(payload.relationType) ?? "related",
      direction: payload.direction === undefined ? undefined : normalizeDirection(payload.direction),
      label: payload.label === undefined ? undefined : getOptionalString(payload.label) ?? null
    }
  });
}

async function applyGraphEdgeDelete(tx: Prisma.TransactionClient, projectId: string, targetId: string) {
  const edge = await tx.graphEdge.findUnique({ where: { id: targetId }, select: { id: true, projectId: true } });
  if (!edge || edge.projectId !== projectId) {
    throw new Error(`Graph edge ${targetId} does not belong to this project.`);
  }
  await tx.graphEdge.delete({ where: { id: targetId } });
}

async function applyEvidenceCreate(tx: Prisma.TransactionClient, projectId: string, payload: Record<string, unknown>) {
  const sourcePath = getOptionalString(payload.sourcePath);
  const sourceUrl = getOptionalString(payload.sourceUrl);
  await tx.evidence.create({
    data: {
      projectId,
      title: getString(payload.title)?.trim() || "New Evidence",
      kind: normalizeEvidenceKind(getString(payload.kind)),
      storageMode: inferEvidenceStorageMode({
        currentMode: getString(payload.storageMode),
        sourcePath: sourcePath ?? null,
        sourceUrl: sourceUrl ?? null,
        managedPath: getOptionalString(payload.managedPath) ?? null
      }),
      content: getString(payload.content) ?? "",
      sourcePath: sourcePath ?? null,
      sourceUrl: sourceUrl ?? null,
      mimeType: getOptionalString(payload.mimeType) ?? null,
      metadata: getOptionalString(payload.metadata) ?? null,
      x: getNumber(payload.x) ?? null,
      y: getNumber(payload.y) ?? null,
      managedPath: getOptionalString(payload.managedPath) ?? null,
      originalFilename: getOptionalString(payload.originalFilename) ?? null,
      fileSizeBytes: getNumber(payload.fileSizeBytes) ?? null
    }
  });
}

async function applyEvidenceUpdate(tx: Prisma.TransactionClient, projectId: string, targetId: string, payload: Record<string, unknown>) {
  const currentEvidence = await ensureEvidenceBelongsToProject(tx, projectId, targetId);
  const nextSourcePath = payload.sourcePath === undefined ? currentEvidence.sourcePath : getOptionalString(payload.sourcePath) ?? null;
  const nextSourceUrl = payload.sourceUrl === undefined ? currentEvidence.sourceUrl : getOptionalString(payload.sourceUrl) ?? null;

  await tx.evidence.update({
    where: { id: targetId },
    data: {
      title: getString(payload.title)?.trim() || currentEvidence.title,
      kind: payload.kind === undefined ? currentEvidence.kind : normalizeEvidenceKind(getString(payload.kind)),
      storageMode: inferEvidenceStorageMode({
        currentMode: payload.storageMode === undefined ? currentEvidence.storageMode : getString(payload.storageMode),
        sourcePath: nextSourcePath,
        sourceUrl: nextSourceUrl,
        managedPath: currentEvidence.managedPath
      }),
      content: payload.content === undefined ? currentEvidence.content : getString(payload.content) ?? "",
      sourcePath: nextSourcePath,
      sourceUrl: nextSourceUrl,
      mimeType: payload.mimeType === undefined ? currentEvidence.mimeType : getOptionalString(payload.mimeType) ?? null,
      metadata: payload.metadata === undefined ? currentEvidence.metadata : getOptionalString(payload.metadata) ?? null,
      x: payload.x === undefined ? currentEvidence.x : getNumber(payload.x) ?? null,
      y: payload.y === undefined ? currentEvidence.y : getNumber(payload.y) ?? null
    }
  });
}

async function applyEvidenceDelete(tx: Prisma.TransactionClient, projectId: string, targetId: string) {
  await ensureEvidenceBelongsToProject(tx, projectId, targetId);
  await tx.evidence.delete({ where: { id: targetId } });
}

async function applyEvidenceLinkAttach(tx: Prisma.TransactionClient, projectId: string, payload: Record<string, unknown>) {
  const nodeId = getString(payload.nodeId);
  const evidenceId = getString(payload.evidenceId);
  if (!nodeId || !evidenceId) {
    throw new Error("Evidence link attach requires nodeId and evidenceId.");
  }
  await ensureNodeBelongsToProject(tx, projectId, nodeId);
  await ensureEvidenceBelongsToProject(tx, projectId, evidenceId);
  await tx.nodeEvidenceLink.create({
    data: {
      nodeId,
      evidenceId,
      role: normalizeEvidenceLinkRole(getString(payload.role)),
      note: getOptionalString(payload.note) ?? null
    }
  });
}

async function applyEvidenceLinkDetach(tx: Prisma.TransactionClient, projectId: string, payload: Record<string, unknown>) {
  const nodeId = getString(payload.nodeId);
  const evidenceId = getString(payload.evidenceId);
  if (!nodeId || !evidenceId) {
    throw new Error("Evidence link detach requires nodeId and evidenceId.");
  }
  await ensureNodeBelongsToProject(tx, projectId, nodeId);
  await ensureEvidenceBelongsToProject(tx, projectId, evidenceId);
  await tx.nodeEvidenceLink.deleteMany({
    where: {
      nodeId,
      evidenceId,
      ...(payload.role !== undefined ? { role: normalizeEvidenceLinkRole(getString(payload.role)) } : {})
    }
  });
}

async function applyOperation(tx: Prisma.TransactionClient, projectId: string, operation: { entityType: string; actionType: string; targetId: string | null; payload: string }) {
  const entityType = normalizePatchEntityType(operation.entityType);
  const actionType = normalizePatchActionType(operation.actionType);
  const payload = parsePayload(operation.payload);

  if (entityType === "node") {
    if (actionType === "create") return applyNodeCreate(tx, projectId, payload);
    if (!operation.targetId) throw new Error("Node patch operation requires targetId.");
    if (actionType === "update") return applyNodeUpdate(tx, projectId, operation.targetId, payload);
    return applyNodeDelete(tx, projectId, operation.targetId);
  }

  if (entityType === "block") {
    if (actionType === "create") return applyBlockCreate(tx, projectId, payload);
    if (!operation.targetId) throw new Error("Block patch operation requires targetId.");
    if (actionType === "update") return applyBlockUpdate(tx, projectId, operation.targetId, payload);
    return applyBlockDelete(tx, projectId, operation.targetId);
  }

  if (entityType === "graph_edge") {
    if (actionType === "create") return applyGraphEdgeCreate(tx, projectId, payload);
    if (!operation.targetId) throw new Error("Graph edge patch operation requires targetId.");
    if (actionType === "update") return applyGraphEdgeUpdate(tx, projectId, operation.targetId, payload);
    return applyGraphEdgeDelete(tx, projectId, operation.targetId);
  }

  if (entityType === "evidence") {
    if (actionType === "create") return applyEvidenceCreate(tx, projectId, payload);
    if (!operation.targetId) throw new Error("Evidence patch operation requires targetId.");
    if (actionType === "update") return applyEvidenceUpdate(tx, projectId, operation.targetId, payload);
    return applyEvidenceDelete(tx, projectId, operation.targetId);
  }

  if (actionType === "attach") {
    return applyEvidenceLinkAttach(tx, projectId, payload);
  }
  return applyEvidenceLinkDetach(tx, projectId, payload);
}

export async function applyPatchProposal(proposalId: string) {
  const proposal = await prisma.patchProposal.findUnique({
    where: { id: proposalId },
    include: {
      operations: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }]
      }
    }
  });

  if (!proposal) {
    throw new Error("Patch proposal not found.");
  }
  if (normalizePatchStatus(proposal.status) !== "pending_review") {
    throw new Error("Only pending_review patch proposals can be applied.");
  }

  await prisma.$transaction(async (tx) => {
    for (const operation of proposal.operations) {
      await applyOperation(tx, proposal.projectId, operation);
    }

    await tx.patchProposal.update({
      where: { id: proposal.id },
      data: { status: "applied" }
    });
  });

  return prisma.patchProposal.findUnique({
    where: { id: proposalId },
    include: { operations: { orderBy: [{ order: "asc" }, { createdAt: "asc" }] } }
  });
}

export async function rejectPatchProposal(proposalId: string) {
  const proposal = await prisma.patchProposal.findUnique({ where: { id: proposalId } });
  if (!proposal) {
    throw new Error("Patch proposal not found.");
  }
  if (normalizePatchStatus(proposal.status) !== "pending_review") {
    throw new Error("Only pending_review patch proposals can be rejected.");
  }

  return prisma.patchProposal.update({
    where: { id: proposalId },
    data: { status: "rejected" },
    include: { operations: { orderBy: [{ order: "asc" }, { createdAt: "asc" }] } }
  });
}


