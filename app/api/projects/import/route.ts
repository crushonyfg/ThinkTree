import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type ImportBlock = {
  content?: string;
  source?: string;
};

type ImportNode = {
  key?: string;
  title?: string;
  x?: number | null;
  y?: number | null;
  graphWidth?: number | null;
  graphHeight?: number | null;
  graphShape?: string;
  blocks?: ImportBlock[];
  children?: ImportNode[];
};

type ImportGraphEdge = {
  sourceKey?: string;
  targetKey?: string;
  relationType?: string;
  direction?: string;
  label?: string | null;
};

async function createNodesRecursively(
  tx: Prisma.TransactionClient,
  projectId: string,
  nodes: ImportNode[],
  keyMap: Map<string, string>,
  parentId: string | null = null,
  pathPrefix = ""
) {
  for (const [index, node] of nodes.entries()) {
    const pathKey = pathPrefix ? `${pathPrefix}.${index + 1}` : `${index + 1}`;
    const nodeKey = node.key?.trim() || pathKey;
    const blocks = Array.isArray(node.blocks) ? node.blocks : [];

    const createdNode = await tx.node.create({
      data: {
        projectId,
        parentId,
        title: node.title?.trim() || "Untitled Node",
        order: index,
        x: typeof node.x === "number" ? node.x : null,
        y: typeof node.y === "number" ? node.y : null,
        graphWidth: typeof node.graphWidth === "number" ? node.graphWidth : null,
        graphHeight: typeof node.graphHeight === "number" ? node.graphHeight : null,
        graphShape:
          node.graphShape === "square" || node.graphShape === "pill" ? node.graphShape : "rounded",
        blocks: {
          create:
            blocks.length > 0
              ? blocks.map((block) => ({
                  content: block.content ?? "",
                  source: block.source?.trim() || "user"
                }))
              : [
                  {
                    content: "",
                    source: "user"
                  }
                ]
        }
      }
    });

    keyMap.set(nodeKey, createdNode.id);

    if (Array.isArray(node.children) && node.children.length > 0) {
      await createNodesRecursively(tx, projectId, node.children, keyMap, createdNode.id, pathKey);
    }
  }
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    title?: string;
    tree?: ImportNode[];
    graphEdges?: ImportGraphEdge[];
  };

  const title = body.title?.trim() || "Imported Project";
  const tree = Array.isArray(body.tree) ? body.tree : [];
  const graphEdges = Array.isArray(body.graphEdges) ? body.graphEdges : [];

  const project = await prisma.$transaction(async (tx) => {
    const createdProject = await tx.project.create({
      data: {
        title
      }
    });

    const keyMap = new Map<string, string>();

    if (tree.length > 0) {
      await createNodesRecursively(tx, createdProject.id, tree, keyMap);
    } else {
      const root = await tx.node.create({
        data: {
          projectId: createdProject.id,
          parentId: null,
          title: "Root",
          order: 0,
          blocks: {
            create: {
              content: `# ${title}\n\nImported project is ready for editing.`,
              source: "user"
            }
          }
        }
      });
      keyMap.set("1", root.id);
    }

    for (const edge of graphEdges) {
      const sourceNodeId = edge.sourceKey ? keyMap.get(edge.sourceKey) : null;
      const targetNodeId = edge.targetKey ? keyMap.get(edge.targetKey) : null;
      if (!sourceNodeId || !targetNodeId || sourceNodeId === targetNodeId) {
        continue;
      }

      const relationType = edge.relationType?.trim() || "related";
      if (relationType === "hierarchy") {
        continue;
      }

      const direction = edge.direction === "forward" ? "forward" : "bidirectional";
      const shouldCanonicalize = direction === "bidirectional" && sourceNodeId > targetNodeId;

      await tx.graphEdge.create({
        data: {
          projectId: createdProject.id,
          sourceNodeId: shouldCanonicalize ? targetNodeId : sourceNodeId,
          targetNodeId: shouldCanonicalize ? sourceNodeId : targetNodeId,
          relationType,
          direction,
          label: edge.label?.trim() || null
        }
      });
    }

    return createdProject;
  });

  return NextResponse.json(project, { status: 201 });
}

