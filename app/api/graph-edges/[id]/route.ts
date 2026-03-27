import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function DELETE(_: Request, { params }: RouteContext) {
  const edge = await prisma.graphEdge.findUnique({
    where: { id: params.id },
    include: {
      sourceNode: {
        select: { id: true, title: true }
      },
      targetNode: {
        select: { id: true, title: true }
      }
    }
  });

  if (!edge) {
    return NextResponse.json({ message: "Graph edge not found" }, { status: 404 });
  }

  await prisma.graphEdge.delete({
    where: { id: params.id }
  });

  await appendChangeLog(prisma, {
    projectId: edge.projectId,
    actorType: "user",
    actionType: "delete",
    entityType: "graph_edge",
    targetId: edge.id,
    targetLabel: `${edge.sourceNode.title} -> ${edge.targetNode.title}`,
    summary: `Deleted a ${edge.relationType} relation between \"${edge.sourceNode.title}\" and \"${edge.targetNode.title}\".`,
    beforeState: {
      sourceNodeId: edge.sourceNodeId,
      targetNodeId: edge.targetNodeId,
      relationType: edge.relationType,
      direction: edge.direction,
      label: edge.label
    }
  });

  return NextResponse.json({ ok: true });
}
