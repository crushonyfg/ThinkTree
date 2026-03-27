import type { GraphEdge } from "@prisma/client";
import type { GraphEdgeDirection, GraphEdgeRecord, ToolTreeNodeRecord, TreeNode } from "@/lib/types";

function clipText(value: string, max = 220) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "No content yet.";
  }
  if (normalized.length <= max) {
    return normalized;
  }
  return `${normalized.slice(0, max - 3).trimEnd()}...`;
}

function normalizeDirection(direction: string): GraphEdgeDirection {
  return direction === "forward" ? "forward" : "bidirectional";
}

export function serializeGraphEdge(edge: GraphEdge): GraphEdgeRecord {
  return {
    id: edge.id,
    projectId: edge.projectId,
    sourceNodeId: edge.sourceNodeId,
    targetNodeId: edge.targetNodeId,
    relationType: edge.relationType,
    direction: normalizeDirection(edge.direction),
    label: edge.label,
    createdAt: edge.createdAt.toISOString(),
    updatedAt: edge.updatedAt.toISOString()
  };
}

export function buildToolTreeNodes(tree: TreeNode[]) {
  const records: ToolTreeNodeRecord[] = [];

  const visit = (nodes: TreeNode[], parentPath = "") => {
    nodes.forEach((node, index) => {
      const path = parentPath ? `${parentPath}.${index + 1}` : `${index + 1}`;
      records.push({
        id: node.id,
        title: node.title,
        path,
        parentId: node.parentId,
        order: node.order,
        summary: node.summary,
        excerpt: clipText(node.blocks.map((block) => block.content).join("\n\n")),
        blockCount: node.blocks.length,
        childCount: node.children.length,
        x: node.x,
        y: node.y,
        graphWidth: node.graphWidth,
        graphHeight: node.graphHeight,
        graphShape: node.graphShape
      });

      visit(node.children, path);
    });
  };

  visit(tree);
  return records;
}
