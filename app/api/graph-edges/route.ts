import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendChangeLog } from "@/lib/change-log";

type CreateGraphEdgeBody = {
  projectId?: string;
  sourceNodeId?: string;
  targetNodeId?: string;
  relationType?: string;
  direction?: string;
  label?: string | null;
};

export async function POST(request: Request) {
  const body = (await request.json()) as CreateGraphEdgeBody;

  if (!body.projectId || !body.sourceNodeId || !body.targetNodeId) {
    return NextResponse.json({ message: "projectId, sourceNodeId, and targetNodeId are required" }, { status: 400 });
  }

  if (body.sourceNodeId === body.targetNodeId) {
    return NextResponse.json({ message: "A graph edge cannot point to the same node." }, { status: 400 });
  }

  const relationType = body.relationType?.trim() || "related";
  if (relationType === "hierarchy") {
    return NextResponse.json({ message: "Use the node move API for hierarchy edges." }, { status: 400 });
  }

  const direction = body.direction === "forward" ? "forward" : "bidirectional";
  const shouldCanonicalize = direction === "bidirectional" && body.sourceNodeId > body.targetNodeId;
  const sourceNodeId = shouldCanonicalize ? body.targetNodeId : body.sourceNodeId;
  const targetNodeId = shouldCanonicalize ? body.sourceNodeId : body.targetNodeId;

  const nodes = await prisma.node.findMany({
    where: {
      id: { in: [sourceNodeId, targetNodeId] }
    },
    select: { id: true, projectId: true, title: true }
  });

  if (nodes.length !== 2 || nodes.some((node) => node.projectId !== body.projectId)) {
    return NextResponse.json({ message: "Both nodes must belong to the selected project." }, { status: 400 });
  }

  try {
    const edge = await prisma.graphEdge.create({
      data: {
        projectId: body.projectId,
        sourceNodeId,
        targetNodeId,
        relationType,
        direction,
        label: body.label?.trim() || null
      }
    });

    const sourceNode = nodes.find((node) => node.id === sourceNodeId);
    const targetNode = nodes.find((node) => node.id === targetNodeId);
    await appendChangeLog(prisma, {
      projectId: body.projectId,
      actorType: "user",
      actionType: "create",
      entityType: "graph_edge",
      targetId: edge.id,
      targetLabel: `${sourceNode?.title ?? sourceNodeId} -> ${targetNode?.title ?? targetNodeId}`,
      summary: `Created a ${relationType} relation between \"${sourceNode?.title ?? sourceNodeId}\" and \"${targetNode?.title ?? targetNodeId}\".`,
      afterState: {
        sourceNodeId,
        targetNodeId,
        relationType,
        direction,
        label: edge.label
      }
    });

    return NextResponse.json(edge, { status: 201 });
  } catch {
    return NextResponse.json({ message: "This graph relation already exists." }, { status: 409 });
  }
}
