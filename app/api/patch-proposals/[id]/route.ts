import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";
import { serializePatchProposalDetail } from "@/lib/patch-records";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function GET(_: Request, { params }: RouteContext) {
  const proposal = await prisma.patchProposal.findUnique({
    where: { id: params.id },
    include: {
      operations: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }]
      }
    }
  });

  if (!proposal) {
    return NextResponse.json({ message: "Patch proposal not found" }, { status: 404 });
  }

  return NextResponse.json(serializePatchProposalDetail(proposal));
}

export async function DELETE(_: Request, { params }: RouteContext) {
  const proposal = await prisma.patchProposal.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      projectId: true,
      title: true,
      status: true
    }
  });

  if (!proposal) {
    return NextResponse.json({ message: "Patch proposal not found" }, { status: 404 });
  }

  if (proposal.status === "applied") {
    return NextResponse.json(
      { message: "Applied patch proposals are kept for audit and cannot be deleted." },
      { status: 409 }
    );
  }

  await prisma.patchProposal.delete({
    where: { id: params.id }
  });

  await appendChangeLog(prisma, {
    projectId: proposal.projectId,
    actorType: "user",
    actionType: "delete",
    entityType: "patch_proposal",
    targetId: proposal.id,
    targetLabel: proposal.title,
    summary: `Deleted patch proposal \"${proposal.title}\".`,
    beforeState: {
      status: proposal.status
    },
    metadata: {
      deletedProposalId: proposal.id
    }
  });

  return NextResponse.json({ ok: true });
}
