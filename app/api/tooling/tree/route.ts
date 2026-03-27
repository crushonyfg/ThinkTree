import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildToolTreeNodes, serializeGraphEdge } from "@/lib/tooling-records";
import { buildTree } from "@/lib/tree";
import type { ToolProjectTreeResponse } from "@/lib/types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");

  if (!projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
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

  const tree = buildTree(project.nodes);
  return NextResponse.json({
    projectId: project.id,
    projectTitle: project.title,
    tree,
    nodes: buildToolTreeNodes(tree),
    graphEdges: project.graphEdges.map(serializeGraphEdge),
    stats: {
      nodeCount: project.nodes.length,
      edgeCount: project.graphEdges.length
    }
  } satisfies ToolProjectTreeResponse);
}