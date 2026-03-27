import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";
import { rejectPatchProposal } from "@/lib/patch-apply";
import { serializePatchProposalDetail } from "@/lib/patch-records";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function POST(_: Request, { params }: RouteContext) {
  try {
    const proposal = await rejectPatchProposal(params.id);
    await appendChangeLog(prisma, {
      projectId: proposal.projectId,
      patchProposalId: proposal.id,
      actorType: "user",
      actionType: "reject",
      entityType: "patch_proposal",
      targetId: proposal.id,
      targetLabel: proposal.title,
      summary: `Rejected patch proposal \"${proposal.title}\".`,
      afterState: {
        status: proposal.status,
        operationCount: proposal.operations.length
      }
    });
    return NextResponse.json(serializePatchProposalDetail(proposal));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to reject patch proposal";
    return NextResponse.json({ message }, { status: 400 });
  }
}
