import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";
import { applyPatchProposal } from "@/lib/patch-apply";
import { serializePatchProposalDetail } from "@/lib/patch-records";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function POST(_: Request, { params }: RouteContext) {
  try {
    const proposal = await applyPatchProposal(params.id);
    if (!proposal) {
      return NextResponse.json({ message: "Patch proposal not found" }, { status: 404 });
    }

    await appendChangeLog(prisma, {
      projectId: proposal.projectId,
      patchProposalId: proposal.id,
      actorType: "user",
      actionType: "apply",
      entityType: "patch_proposal",
      targetId: proposal.id,
      targetLabel: proposal.title,
      summary: `Applied patch proposal \"${proposal.title}\".`,
      afterState: {
        status: proposal.status,
        operationCount: proposal.operations.length
      }
    });

    return NextResponse.json(serializePatchProposalDetail(proposal));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to apply patch proposal";
    return NextResponse.json({ message }, { status: 400 });
  }
}
