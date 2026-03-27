import type { PrismaClient } from "@prisma/client";
import type { TreeNode } from "@/lib/types";

type FlatNode = {
  id: string;
  projectId: string;
  parentId: string | null;
  title: string;
  summary: string | null;
  order: number;
  x: number | null;
  y: number | null;
  graphWidth: number | null;
  graphHeight: number | null;
  graphShape: string;
  manualEditedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  blocks: Array<{
    id: string;
    nodeId: string;
    content: string;
    source: string;
    createdAt: Date;
    updatedAt: Date;
  }>;
};

export function buildTree(nodes: FlatNode[]): TreeNode[] {
  const nodeMap = new Map<string, TreeNode>();
  const roots: TreeNode[] = [];

  for (const node of nodes) {
    nodeMap.set(node.id, {
      id: node.id,
      projectId: node.projectId,
      parentId: node.parentId,
      title: node.title,
      summary: node.summary,
      order: node.order,
      x: node.x,
      y: node.y,
      graphWidth: node.graphWidth,
      graphHeight: node.graphHeight,
      graphShape:
        node.graphShape === "square" || node.graphShape === "pill" ? node.graphShape : "rounded",
      manualEditedAt: node.manualEditedAt?.toISOString() ?? null,
      createdAt: node.createdAt.toISOString(),
      updatedAt: node.updatedAt.toISOString(),
      blocks: node.blocks.map((block) => ({
        ...block,
        createdAt: block.createdAt.toISOString(),
        updatedAt: block.updatedAt.toISOString()
      })),
      children: []
    });
  }

  for (const node of nodeMap.values()) {
    if (node.parentId && nodeMap.has(node.parentId)) {
      nodeMap.get(node.parentId)?.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortRecursively = (items: TreeNode[]) => {
    items.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
    for (const item of items) {
      sortRecursively(item.children);
    }
  };

  sortRecursively(roots);
  return roots;
}

export function ensureValidNodeMove(
  nodes: Array<{ id: string; parentId: string | null }>,
  nodeId: string,
  nextParentId: string | null
): { ok: true } | { ok: false; message: string } {
  if (nodeId === nextParentId) {
    return { ok: false, message: "Node cannot be its own parent." };
  }

  const parentMap = new Map(nodes.map((node) => [node.id, node.parentId]));
  let cursor = nextParentId;

  while (cursor) {
    if (cursor === nodeId) {
      return { ok: false, message: "Node cannot move into one of its descendants." };
    }
    cursor = parentMap.get(cursor) ?? null;
  }

  return { ok: true };
}

export function clampIndex(index: number, max: number) {
  if (Number.isNaN(index)) {
    return max;
  }

  return Math.max(0, Math.min(index, max));
}

export async function reindexSiblings(prisma: PrismaClient, projectId: string, parentId: string | null) {
  const siblings = await prisma.node.findMany({
    where: { projectId, parentId },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }]
  });

  await Promise.all(
    siblings.map((sibling, index) =>
      prisma.node.update({
        where: { id: sibling.id },
        data: { order: index }
      })
    )
  );
}
