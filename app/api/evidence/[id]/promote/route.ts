import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function POST(request: Request, { params }: RouteContext) {
  const body = (await request.json().catch(() => ({}))) as {
    parentId?: string | null;
    title?: string;
    createLinkRole?: string;
  };

  const evidence = await prisma.evidence.findUnique({
    where: { id: params.id },
    include: {
      links: {
        orderBy: [{ createdAt: "asc" }]
      }
    }
  });

  if (!evidence) {
    return NextResponse.json({ message: "Evidence not found" }, { status: 404 });
  }

  const parentId = body.parentId === undefined ? null : body.parentId;
  if (parentId) {
    const parentNode = await prisma.node.findUnique({
      where: { id: parentId },
      select: { id: true, projectId: true }
    });

    if (!parentNode || parentNode.projectId !== evidence.projectId) {
      return NextResponse.json({ message: "parentId must belong to the same project." }, { status: 400 });
    }
  }

  const siblingCount = await prisma.node.count({
    where: {
      projectId: evidence.projectId,
      parentId
    }
  });

  const newNode = await prisma.$transaction(async (tx) => {
    const node = await tx.node.create({
      data: {
        projectId: evidence.projectId,
        parentId,
        title: body.title?.trim() || evidence.title,
        summary: `Document-style node promoted from evidence \"${evidence.title}\".`,
        order: siblingCount,
        x: evidence.x,
        y: evidence.y,
        blocks: {
          create: {
            content: evidence.content || "",
            source: `evidence:${evidence.id}`
          }
        }
      },
      include: {
        blocks: {
          orderBy: { createdAt: "asc" }
        }
      }
    });

    await tx.nodeEvidenceLink.create({
      data: {
        nodeId: node.id,
        evidenceId: evidence.id,
        role: body.createLinkRole?.trim() || "derived"
      }
    });

    return node;
  });

  await appendChangeLog(prisma, {
    projectId: evidence.projectId,
    actorType: "user",
    actionType: "promote",
    entityType: "evidence",
    targetId: evidence.id,
    targetLabel: evidence.title,
    summary: `Promoted evidence \"${evidence.title}\" into node \"${newNode.title}\".`,
    afterState: {
      nodeId: newNode.id,
      parentId: newNode.parentId,
      createLinkRole: body.createLinkRole?.trim() || "derived"
    }
  });

  return NextResponse.json({
    node: {
      id: newNode.id,
      title: newNode.title,
      parentId: newNode.parentId,
      x: newNode.x,
      y: newNode.y
    },
    evidenceId: evidence.id
  });
}
