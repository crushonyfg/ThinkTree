import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const body = (await request.json()) as { content?: string };

  const currentBlock = await prisma.block.findUnique({
    where: { id: params.id },
    include: {
      node: {
        select: {
          id: true,
          title: true,
          projectId: true
        }
      }
    }
  });

  if (!currentBlock) {
    return NextResponse.json({ message: "Block not found" }, { status: 404 });
  }

  const block = await prisma.block.update({
    where: { id: params.id },
    data: {
      content: body.content ?? ""
    }
  });

  await prisma.node.update({
    where: { id: block.nodeId },
    data: {
      manualEditedAt: new Date()
    }
  });

  await appendChangeLog(prisma, {
    projectId: currentBlock.node.projectId,
    actorType: "user",
    actionType: "update",
    entityType: "block",
    targetId: block.id,
    targetLabel: currentBlock.node.title,
    summary: `Updated a block in node \"${currentBlock.node.title}\".`,
    beforeState: {
      content: currentBlock.content,
      source: currentBlock.source
    },
    afterState: {
      content: block.content,
      source: block.source
    }
  });

  return NextResponse.json(block);
}

export async function DELETE(_: Request, { params }: RouteContext) {
  const block = await prisma.block.findUnique({
    where: { id: params.id },
    include: {
      node: {
        select: {
          id: true,
          title: true,
          projectId: true
        }
      }
    }
  });

  if (!block) {
    return NextResponse.json({ message: "Block not found" }, { status: 404 });
  }

  await prisma.block.delete({
    where: { id: params.id }
  });

  await prisma.node.update({
    where: { id: block.nodeId },
    data: {
      manualEditedAt: new Date()
    }
  });

  await appendChangeLog(prisma, {
    projectId: block.node.projectId,
    actorType: "user",
    actionType: "delete",
    entityType: "block",
    targetId: block.id,
    targetLabel: block.node.title,
    summary: `Deleted a block from node \"${block.node.title}\".`,
    beforeState: {
      content: block.content,
      source: block.source
    }
  });

  return NextResponse.json({ ok: true });
}
