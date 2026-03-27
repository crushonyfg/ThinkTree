import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    projectId?: string;
    parentId?: string | null;
    title?: string;
    summary?: string | null;
  };

  if (!body.projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  const siblingCount = await prisma.node.count({
    where: {
      projectId: body.projectId,
      parentId: body.parentId ?? null
    }
  });

  const node = await prisma.node.create({
    data: {
      projectId: body.projectId,
      parentId: body.parentId ?? null,
      title: body.title?.trim() || "New Node",
      summary: body.summary?.trim() || null,
      order: siblingCount,
      blocks: {
        create: {
          content: "",
          source: "user"
        }
      }
    },
    include: {
      blocks: true
    }
  });

  await appendChangeLog(prisma, {
    projectId: node.projectId,
    actorType: "user",
    actionType: "create",
    entityType: "node",
    targetId: node.id,
    targetLabel: node.title,
    summary: `Created node \"${node.title}\".`,
    afterState: {
      title: node.title,
      summary: node.summary,
      parentId: node.parentId,
      order: node.order
    }
  });

  return NextResponse.json(node, { status: 201 });
}
