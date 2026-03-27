import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";
import { serializePatchProposalDetail, serializePatchProposalSummary } from "@/lib/patch-records";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");

  if (!projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  const proposals = await prisma.patchProposal.findMany({
    where: { projectId },
    include: {
      _count: {
        select: { operations: true }
      }
    },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }]
  });

  return NextResponse.json(proposals.map(serializePatchProposalSummary));
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    projectId?: string;
    title?: string;
    summary?: string | null;
    sourceType?: string;
    sourceSessionId?: string | null;
    sourceEvidenceId?: string | null;
    operations?: Array<{
      entityType?: string;
      actionType?: string;
      targetId?: string | null;
      payload?: unknown;
    }>;
  };

  if (!body.projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  const operations = Array.isArray(body.operations) ? body.operations : [];
  if (!operations.length) {
    return NextResponse.json({ message: "At least one patch operation is required." }, { status: 400 });
  }

  if (body.sourceSessionId) {
    const session = await prisma.session.findUnique({
      where: { id: body.sourceSessionId },
      select: { id: true, projectId: true }
    });
    if (!session || session.projectId !== body.projectId) {
      return NextResponse.json({ message: "sourceSessionId must belong to the selected project." }, { status: 400 });
    }
  }

  if (body.sourceEvidenceId) {
    const evidence = await prisma.evidence.findUnique({
      where: { id: body.sourceEvidenceId },
      select: { id: true, projectId: true }
    });
    if (!evidence || evidence.projectId !== body.projectId) {
      return NextResponse.json({ message: "sourceEvidenceId must belong to the selected project." }, { status: 400 });
    }
  }

  const proposal = await prisma.patchProposal.create({
    data: {
      projectId: body.projectId,
      title: body.title?.trim() || "Untitled Patch Proposal",
      summary: body.summary?.trim() || null,
      sourceType: body.sourceType?.trim() || "manual",
      sourceSessionId: body.sourceSessionId?.trim() || null,
      sourceEvidenceId: body.sourceEvidenceId?.trim() || null,
      operations: {
        create: operations.map((operation, index) => ({
          order: index,
          entityType: operation.entityType?.trim() || "node",
          actionType: operation.actionType?.trim() || "create",
          targetId: operation.targetId?.trim() || null,
          payload: JSON.stringify(operation.payload ?? {})
        }))
      }
    },
    include: {
      operations: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }]
      }
    }
  });

  await appendChangeLog(prisma, {
    projectId: proposal.projectId,
    patchProposalId: proposal.id,
    actorType: "user",
    actionType: "propose",
    entityType: "patch_proposal",
    targetId: proposal.id,
    targetLabel: proposal.title,
    summary: `Created patch proposal \"${proposal.title}\".`,
    afterState: {
      status: proposal.status,
      sourceType: proposal.sourceType,
      operationCount: proposal.operations.length
    },
    metadata: {
      operationCount: proposal.operations.length,
      operations: proposal.operations.map((operation) => ({
        order: operation.order,
        entityType: operation.entityType,
        actionType: operation.actionType,
        targetId: operation.targetId
      }))
    }
  });

  return NextResponse.json(serializePatchProposalDetail(proposal), { status: 201 });
}
