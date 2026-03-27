import type { Evidence, GraphEdge, NodeEvidenceLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildTree } from "@/lib/tree";
import type {
  EvidenceKind,
  SessionScopeMode,
  ToolContextEvidenceRecord,
  ToolContextNodeRecord,
  ToolContextRelationRecord,
  ToolProjectContextResponse,
  TreeNode
} from "@/lib/types";

export type ContextNodeSnippet = ToolContextNodeRecord;
export type ContextRelationSnippet = ToolContextRelationRecord;
export type ContextEvidenceSnippet = ToolContextEvidenceRecord;
export type SessionContext = ToolProjectContextResponse;

type ContextOptions = {
  descendantLimit?: number;
  relatedLimit?: number;
  evidenceLimit?: number;
  outlineLimit?: number;
};

type EvidenceWithLinks = Evidence & {
  links: NodeEvidenceLink[];
};

function flattenTree(nodes: TreeNode[]): TreeNode[] {
  const result: TreeNode[] = [];
  const visit = (items: TreeNode[]) => {
    for (const item of items) {
      result.push(item);
      visit(item.children);
    }
  };
  visit(nodes);
  return result;
}

function buildPathLookup(nodes: TreeNode[], parentPath = "", lookup = new Map<string, string>()) {
  nodes.forEach((node, index) => {
    const path = parentPath ? `${parentPath}.${index + 1}` : `${index + 1}`;
    lookup.set(node.id, path);
    buildPathLookup(node.children, path, lookup);
  });
  return lookup;
}

function clipText(value: string, max = 320) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "No content yet.";
  }
  if (normalized.length <= max) {
    return normalized;
  }
  return `${normalized.slice(0, max - 3).trimEnd()}...`;
}

function normalizeEvidenceKind(value: string | null | undefined): EvidenceKind {
  if (value === "file_ref" || value === "path_ref" || value === "chat_excerpt" || value === "external_link") {
    return value;
  }
  return "imported_material";
}

function getNodeSummary(node: TreeNode) {
  return node.summary ? clipText(node.summary, 180) : null;
}

function getNodeExcerpt(node: TreeNode) {
  return clipText(node.blocks.map((block) => block.content).join("\n\n"));
}

function getEvidenceExcerpt(evidence: Pick<Evidence, "content">) {
  return clipText(evidence.content, 260);
}

function toNodeSnippet(node: TreeNode, pathLookup: Map<string, string>): ContextNodeSnippet {
  return {
    id: node.id,
    title: node.title,
    path: pathLookup.get(node.id) ?? node.title,
    summary: getNodeSummary(node),
    excerpt: getNodeExcerpt(node)
  };
}

function toEvidenceSnippet(evidence: EvidenceWithLinks): ContextEvidenceSnippet {
  return {
    id: evidence.id,
    title: evidence.title,
    kind: normalizeEvidenceKind(evidence.kind),
    storageMode: evidence.storageMode ?? "inline",
    originalFilename: evidence.originalFilename,
    excerpt: getEvidenceExcerpt(evidence),
    sourcePath: evidence.sourcePath,
    sourceUrl: evidence.sourceUrl,
    linkedNodeCount: evidence.links.length
  };
}

function collectAncestors(node: TreeNode, nodeMap: Map<string, TreeNode>, pathLookup: Map<string, string>) {
  const ancestors: ContextNodeSnippet[] = [];
  let cursor = node.parentId ? nodeMap.get(node.parentId) ?? null : null;

  while (cursor) {
    ancestors.unshift(toNodeSnippet(cursor, pathLookup));
    cursor = cursor.parentId ? nodeMap.get(cursor.parentId) ?? null : null;
  }

  return ancestors;
}

function collectDescendants(node: TreeNode, pathLookup: Map<string, string>, limit: number) {
  const descendants: ContextNodeSnippet[] = [];

  const visit = (items: TreeNode[]) => {
    for (const item of items) {
      if (descendants.length >= limit) {
        return;
      }
      descendants.push(toNodeSnippet(item, pathLookup));
      visit(item.children);
    }
  };

  visit(node.children);
  return descendants;
}

function collectRelatedNodes(
  edges: GraphEdge[],
  nodeId: string,
  nodeMap: Map<string, TreeNode>,
  pathLookup: Map<string, string>,
  limit: number
) {
  const seen = new Set<string>();
  const related: ContextRelationSnippet[] = [];

  edges.forEach((edge) => {
    if (related.length >= limit) {
      return;
    }
    if (edge.sourceNodeId !== nodeId && edge.targetNodeId !== nodeId) {
      return;
    }

    const otherNodeId = edge.sourceNodeId === nodeId ? edge.targetNodeId : edge.sourceNodeId;
    const dedupeKey = `${otherNodeId}:${edge.relationType}:${edge.direction}:${edge.label ?? ""}`;
    if (seen.has(dedupeKey)) {
      return;
    }

    const otherNode = nodeMap.get(otherNodeId);
    if (!otherNode) {
      return;
    }

    seen.add(dedupeKey);
    related.push({
      ...toNodeSnippet(otherNode, pathLookup),
      relationType: edge.relationType,
      direction: edge.direction,
      label: edge.label
    });
  });

  return related;
}

function collectEvidence(
  evidences: EvidenceWithLinks[],
  relevantNodeIds: Set<string>,
  scopeMode: SessionScopeMode,
  limit: number
) {
  const filtered = scopeMode === "project"
    ? evidences
    : evidences.filter((evidence) => evidence.links.some((link) => relevantNodeIds.has(link.nodeId)));

  return filtered.slice(0, limit).map(toEvidenceSnippet);
}

function formatNodeBullet(snippet: ContextNodeSnippet) {
  const summaryPart = snippet.summary ? ` | purpose: ${snippet.summary}` : "";
  return `- ${snippet.path} ${snippet.title}${summaryPart} | detail: ${snippet.excerpt}`;
}

function formatRelationBullet(snippet: ContextRelationSnippet) {
  const labelPart = snippet.label ? ` [${snippet.label}]` : "";
  const summaryPart = snippet.summary ? ` | purpose: ${snippet.summary}` : "";
  return `- ${snippet.relationType}${labelPart} -> ${snippet.path} ${snippet.title}${summaryPart} | detail: ${snippet.excerpt}`;
}

function formatEvidenceBullet(snippet: ContextEvidenceSnippet) {
  const locator = snippet.sourcePath ?? snippet.sourceUrl ?? "inline";
  return `- ${snippet.kind} ${snippet.title} (${locator}): ${snippet.excerpt}`;
}

function buildPromptContext({
  projectTitle,
  scopeMode,
  anchorNode,
  ancestors,
  descendants,
  relatedNodes,
  evidence,
  outlineFocus,
  totalNodeCount,
  totalEdgeCount,
  totalEvidenceCount
}: {
  projectTitle: string;
  scopeMode: SessionScopeMode;
  anchorNode: ContextNodeSnippet | null;
  ancestors: ContextNodeSnippet[];
  descendants: ContextNodeSnippet[];
  relatedNodes: ContextRelationSnippet[];
  evidence: ContextEvidenceSnippet[];
  outlineFocus: ContextNodeSnippet[];
  totalNodeCount: number;
  totalEdgeCount: number;
  totalEvidenceCount: number;
}) {
  const sections: string[] = [
    `Project: ${projectTitle}`,
    `Scope mode: ${scopeMode}`,
    `Project size: ${totalNodeCount} node(s), ${totalEdgeCount} semantic graph edge(s), ${totalEvidenceCount} evidence record(s)`
  ];

  if (anchorNode) {
    sections.push(`Anchor node: ${anchorNode.path} ${anchorNode.title}`);
    if (anchorNode.summary) {
      sections.push(`Anchor purpose: ${anchorNode.summary}`);
    }
    sections.push(`Anchor detail: ${anchorNode.excerpt}`);
  } else {
    sections.push("Anchor node: none selected. Use project-level context.");
  }

  if (ancestors.length) {
    sections.push(`Ancestors:\n${ancestors.map(formatNodeBullet).join("\n")}`);
  }

  if (descendants.length) {
    sections.push(`Nearby descendants:\n${descendants.map(formatNodeBullet).join("\n")}`);
  }

  if (relatedNodes.length) {
    sections.push(`Connected graph context:\n${relatedNodes.map(formatRelationBullet).join("\n")}`);
  }

  if (evidence.length) {
    sections.push(`Relevant evidence:\n${evidence.map(formatEvidenceBullet).join("\n")}`);
  }

  if (outlineFocus.length) {
    sections.push(`Outline focus:\n${outlineFocus.map(formatNodeBullet).join("\n")}`);
  }

  return sections.join("\n\n");
}

export async function buildSessionContext(
  projectId: string,
  primaryNodeId: string | null,
  scopeMode: SessionScopeMode,
  options: ContextOptions = {}
) {
  const descendantLimit = options.descendantLimit ?? 6;
  const relatedLimit = options.relatedLimit ?? 8;
  const evidenceLimit = options.evidenceLimit ?? 6;
  const outlineLimit = options.outlineLimit ?? (scopeMode === "project" ? 10 : 5);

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
      },
      evidences: {
        include: {
          links: {
            orderBy: [{ createdAt: "asc" }]
          }
        },
        orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }]
      }
    }
  });

  if (!project) {
    throw new Error("Project not found");
  }

  const tree = buildTree(project.nodes);
  const flatNodes = flattenTree(tree);
  const pathLookup = buildPathLookup(tree);
  const nodeMap = new Map(flatNodes.map((node) => [node.id, node]));
  const anchorNode = primaryNodeId ? nodeMap.get(primaryNodeId) ?? null : null;
  const ancestors = anchorNode ? collectAncestors(anchorNode, nodeMap, pathLookup) : [];
  const descendants = anchorNode ? collectDescendants(anchorNode, pathLookup, descendantLimit) : [];
  const relatedNodes = anchorNode && scopeMode !== "node"
    ? collectRelatedNodes(project.graphEdges, anchorNode.id, nodeMap, pathLookup, relatedLimit)
    : [];
  const outlineFocusSource = anchorNode ? [anchorNode, ...anchorNode.children.slice(0, Math.max(0, outlineLimit - 1))] : flatNodes.slice(0, outlineLimit);
  const outlineFocus = outlineFocusSource.map((node) => toNodeSnippet(node, pathLookup));

  const relevantNodeIds = new Set<string>();
  if (anchorNode) {
    relevantNodeIds.add(anchorNode.id);
  }
  ancestors.forEach((item) => relevantNodeIds.add(item.id));
  descendants.forEach((item) => relevantNodeIds.add(item.id));
  relatedNodes.forEach((item) => relevantNodeIds.add(item.id));
  outlineFocus.forEach((item) => relevantNodeIds.add(item.id));

  const evidence = collectEvidence(project.evidences, relevantNodeIds, scopeMode, evidenceLimit);
  const promptContext = buildPromptContext({
    projectTitle: project.title,
    scopeMode,
    anchorNode: anchorNode ? toNodeSnippet(anchorNode, pathLookup) : null,
    ancestors,
    descendants,
    relatedNodes,
    evidence,
    outlineFocus,
    totalNodeCount: flatNodes.length,
    totalEdgeCount: project.graphEdges.length,
    totalEvidenceCount: project.evidences.length
  });

  return {
    projectId: project.id,
    projectTitle: project.title,
    scopeMode,
    anchorNode: anchorNode ? toNodeSnippet(anchorNode, pathLookup) : null,
    ancestors,
    descendants,
    relatedNodes,
    evidence,
    promptContext,
    stats: {
      nodeCount: flatNodes.length,
      edgeCount: project.graphEdges.length,
      evidenceCount: project.evidences.length,
      ancestorCount: ancestors.length,
      descendantCount: descendants.length,
      relatedCount: relatedNodes.length
    }
  } satisfies ToolProjectContextResponse;
}
