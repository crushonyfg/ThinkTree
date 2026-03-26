import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { GraphEdgeDirection } from "@/lib/types";
import { buildTree } from "@/lib/tree";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function GET(_: Request, { params }: RouteContext) {
  const project = await prisma.project.findUnique({
    where: { id: params.id },
    include: {
      nodes: {
        include: {
          blocks: {
            orderBy: { createdAt: "asc" }
          }
        },
        orderBy: [{ parentId: "asc" }, { order: "asc" }, { createdAt: "asc" }]
      },
      graphEdges: {
        orderBy: [{ createdAt: "asc" }]
      }
    }
  });

  if (!project) {
    return NextResponse.json({ message: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: project.id,
    title: project.title,
    tree: buildTree(project.nodes),
    graphEdges: project.graphEdges.map((edge) => ({
      id: edge.id,
      projectId: edge.projectId,
      sourceNodeId: edge.sourceNodeId,
      targetNodeId: edge.targetNodeId,
      relationType: edge.relationType,
      direction: edge.direction as GraphEdgeDirection,
      label: edge.label,
      createdAt: edge.createdAt.toISOString(),
      updatedAt: edge.updatedAt.toISOString()
    }))
  });
}
