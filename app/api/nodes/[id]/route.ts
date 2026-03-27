import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";
import { clampIndex, ensureValidNodeMove, reindexSiblings } from "@/lib/tree";

type RouteContext = {
  params: {
    id: string;
  };
};

function normalizeDimension(value: number | null | undefined, fallback: number | null, min: number, max: number) {
  if (value === undefined) {
    return fallback;
  }

  if (value === null) {
    return null;
  }

  return Math.min(Math.max(value, min), max);
}

function normalizeShape(value: string | undefined, fallback: string) {
  if (value === undefined) {
    return fallback;
  }

  return value === "square" || value === "pill" ? value : "rounded";
}

function buildNodeState(node: {
  id: string;
  title: string;
  summary: string | null;
  parentId: string | null;
  order: number;
  x: number | null;
  y: number | null;
  graphWidth: number | null;
  graphHeight: number | null;
  graphShape: string;
}) {
  return {
    id: node.id,
    title: node.title,
    summary: node.summary,
    parentId: node.parentId,
    order: node.order,
    x: node.x,
    y: node.y,
    graphWidth: node.graphWidth,
    graphHeight: node.graphHeight,
    graphShape: node.graphShape
  };
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const body = (await request.json()) as {
    title?: string;
    summary?: string | null;
    parentId?: string | null;
    order?: number;
    x?: number | null;
    y?: number | null;
    graphWidth?: number | null;
    graphHeight?: number | null;
    graphShape?: string;
  };

  const currentNode = await prisma.node.findUnique({
    where: { id: params.id }
  });

  if (!currentNode) {
    return NextResponse.json({ message: "Node not found" }, { status: 404 });
  }

  const nextParentId = body.parentId === undefined ? currentNode.parentId : body.parentId;
  const nextTitle = body.title === undefined ? currentNode.title : body.title?.trim() || currentNode.title;
  const nextSummary = body.summary === undefined ? currentNode.summary : body.summary?.trim() || null;
  const nextX = body.x === undefined ? currentNode.x : body.x;
  const nextY = body.y === undefined ? currentNode.y : body.y;
  const nextGraphWidth = normalizeDimension(body.graphWidth, currentNode.graphWidth, 180, 420);
  const nextGraphHeight = normalizeDimension(body.graphHeight, currentNode.graphHeight, 96, 220);
  const nextGraphShape = normalizeShape(body.graphShape, currentNode.graphShape);
  const moveRequested = body.parentId !== undefined || typeof body.order === "number";

  if (nextParentId !== currentNode.parentId) {
    const allNodes = await prisma.node.findMany({
      where: { projectId: currentNode.projectId },
      select: { id: true, parentId: true }
    });

    const moveCheck = ensureValidNodeMove(allNodes, params.id, nextParentId ?? null);
    if (!moveCheck.ok) {
      return NextResponse.json({ message: moveCheck.message }, { status: 400 });
    }
  }

  const beforeState = buildNodeState(currentNode);

  if (!moveRequested) {
    const node = await prisma.node.update({
      where: { id: params.id },
      data: {
        title: nextTitle,
        summary: nextSummary,
        x: nextX,
        y: nextY,
        graphWidth: nextGraphWidth,
        graphHeight: nextGraphHeight,
        graphShape: nextGraphShape,
        manualEditedAt: new Date()
      },
      include: {
        blocks: {
          orderBy: { createdAt: "asc" }
        }
      }
    });

    await appendChangeLog(prisma, {
      projectId: currentNode.projectId,
      actorType: "user",
      actionType: "update",
      entityType: "node",
      targetId: node.id,
      targetLabel: node.title,
      summary: `Updated node \"${node.title}\".`,
      beforeState,
      afterState: buildNodeState(node)
    });

    return NextResponse.json(node);
  }

  const node = await prisma.$transaction(async (tx) => {
    const destinationSiblings = await tx.node.findMany({
      where: {
        projectId: currentNode.projectId,
        parentId: nextParentId,
        NOT: { id: params.id }
      },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      select: { id: true }
    });

    const destinationIds = destinationSiblings.map((sibling) => sibling.id);
    const insertIndex = clampIndex(
      typeof body.order === "number" ? body.order : destinationIds.length,
      destinationIds.length
    );

    destinationIds.splice(insertIndex, 0, params.id);

    if (currentNode.parentId !== nextParentId) {
      const sourceSiblings = await tx.node.findMany({
        where: {
          projectId: currentNode.projectId,
          parentId: currentNode.parentId,
          NOT: { id: params.id }
        },
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        select: { id: true }
      });

      await Promise.all(
        sourceSiblings.map((sibling, index) =>
          tx.node.update({
            where: { id: sibling.id },
            data: { order: index }
          })
        )
      );
    }

    await Promise.all(
      destinationIds.map((id, index) =>
        tx.node.update({
          where: { id },
          data:
            id === params.id
              ? {
                  parentId: nextParentId,
                  order: index,
                  title: nextTitle,
                  summary: nextSummary,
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

    return tx.node.findUnique({
      where: { id: params.id },
      include: {
        blocks: {
          orderBy: { createdAt: "asc" }
        }
      }
    });
  });

  if (node) {
    await appendChangeLog(prisma, {
      projectId: currentNode.projectId,
      actorType: "user",
      actionType: nextParentId !== currentNode.parentId ? "move" : "update",
      entityType: "node",
      targetId: node.id,
      targetLabel: node.title,
      summary:
        nextParentId !== currentNode.parentId
          ? `Moved node \"${node.title}\" to a new parent.`
          : `Updated node \"${node.title}\".`,
      beforeState,
      afterState: buildNodeState(node)
    });
  }

  return NextResponse.json(node);
}

export async function DELETE(_: Request, { params }: RouteContext) {
  const node = await prisma.node.findUnique({
    where: { id: params.id }
  });

  if (!node) {
    return NextResponse.json({ message: "Node not found" }, { status: 404 });
  }

  const beforeState = buildNodeState(node);

  await prisma.node.delete({
    where: { id: params.id }
  });

  await reindexSiblings(prisma, node.projectId, node.parentId);

  await appendChangeLog(prisma, {
    projectId: node.projectId,
    actorType: "user",
    actionType: "delete",
    entityType: "node",
    targetId: node.id,
    targetLabel: node.title,
    summary: `Deleted node \"${node.title}\".`,
    beforeState
  });

  return NextResponse.json({ ok: true });
}
