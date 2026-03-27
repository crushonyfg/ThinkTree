import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    nodeId?: string;
    content?: string;
  };

  if (!body.nodeId) {
    return NextResponse.json({ message: "nodeId is required" }, { status: 400 });
  }

  const node = await prisma.node.findUnique({
    where: { id: body.nodeId },
    select: { id: true, projectId: true, title: true }
  });

  if (!node) {
    return NextResponse.json({ message: "Node not found" }, { status: 404 });
  }

  const block = await prisma.block.create({
    data: {
      nodeId: body.nodeId,
      content: body.content ?? "",
      source: "user"
    }
  });

  await prisma.node.update({
    where: { id: body.nodeId },
    data: {
      manualEditedAt: new Date()
    }
  });

  await appendChangeLog(prisma, {
    projectId: node.projectId,
    actorType: "user",
    actionType: "create",
    entityType: "block",
    targetId: block.id,
    targetLabel: node.title,
    summary: `Created a block in node \"${node.title}\".`,
    afterState: {
      nodeId: block.nodeId,
      content: block.content,
      source: block.source
    }
  });

  return NextResponse.json(block, { status: 201 });
}
