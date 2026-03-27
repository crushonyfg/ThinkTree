import type { EvidenceRecord, GraphEdgeDirection, GraphEdgeRecord, GraphNodeShape, TreeNode } from "@/lib/types";

export type GraphInteractionMode = "select" | "connect-hierarchy" | "connect-related";

export type OutlineEntry = {
  node: TreeNode;
  path: string;
  depth: number;
};

export type GraphPoint = {
  x: number;
  y: number;
};

export type GraphNodeDisplay = {
  width: number;
  height: number;
  shape: GraphNodeShape;
};

export type GraphCard = {
  id: string;
  kind: "node" | "evidence";
  title: string;
  path: string;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  shape: GraphNodeShape;
  parentId: string | null;
  blockCount: number;
  childrenCount: number;
  linkedNodeCount: number;
  evidenceKind: EvidenceRecord["kind"] | null;
  storageMode: EvidenceRecord["storageMode"] | null;
  fileExists: boolean | null;
  active: boolean;
  pending: boolean;
  draggable: boolean;
};

export type GraphRenderableEdge = {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  relationType: string;
  direction: GraphEdgeDirection;
  label: string | null;
  variant: "tree" | "graph" | "evidence";
  d: string;
  active: boolean;
  selectable: boolean;
  midpoint: GraphPoint;
};

export type ProjectExportBlock = {
  content: string;
  source: string;
};

export type ProjectExportNode = {
  key: string;
  title: string;
  x: number | null;
  y: number | null;
  graphWidth: number | null;
  graphHeight: number | null;
  graphShape: GraphNodeShape;
  blocks: ProjectExportBlock[];
  children: ProjectExportNode[];
};

export type ProjectExportGraphEdge = {
  sourceKey: string;
  targetKey: string;
  relationType: string;
  direction: GraphEdgeDirection;
  label: string | null;
};

export type ProjectExport = {
  version: number;
  title: string;
  exportedAt: string;
  tree: ProjectExportNode[];
  graphEdges: ProjectExportGraphEdge[];
};

export const DEFAULT_GRAPH_NODE_WIDTH = 248;
export const DEFAULT_GRAPH_NODE_HEIGHT = 116;
const GRAPH_HORIZONTAL_GAP = 92;
const GRAPH_VERTICAL_GAP = 54;
const GRAPH_PADDING_X = 52;
const GRAPH_PADDING_Y = 48;
const GRAPH_MIN_X = 24;
const GRAPH_MIN_Y = 24;
const GRAPH_MIN_WIDTH = 180;
const GRAPH_MAX_WIDTH = 420;
const GRAPH_MIN_HEIGHT = 96;
const GRAPH_MAX_HEIGHT = 220;
const EVIDENCE_CARD_WIDTH = 188;
const EVIDENCE_CARD_HEIGHT = 88;
const EVIDENCE_ROW_GAP = 18;
const EVIDENCE_COLUMN_GAP = 32;
const EVIDENCE_OFFSET_X = 128;
const EVIDENCE_COLUMN_LIMIT = 4;

export function clampValue(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function normalizeGraphShape(value: string | null | undefined): GraphNodeShape {
  return value === "square" || value === "pill" ? value : "rounded";
}

export function getNodeDisplaySettings(node: Pick<TreeNode, "graphWidth" | "graphHeight" | "graphShape">): GraphNodeDisplay {
  return {
    width: clampValue(node.graphWidth ?? DEFAULT_GRAPH_NODE_WIDTH, GRAPH_MIN_WIDTH, GRAPH_MAX_WIDTH),
    height: clampValue(node.graphHeight ?? DEFAULT_GRAPH_NODE_HEIGHT, GRAPH_MIN_HEIGHT, GRAPH_MAX_HEIGHT),
    shape: normalizeGraphShape(node.graphShape)
  };
}

export function normalizeMathMarkdown(content: string) {
  const blockNormalized = content.replace(/\\\[((?:.|\n)*?)\\\]/g, (_, expression: string) => {
    const trimmed = expression.trim();
    return trimmed ? `$$\n${trimmed}\n$$` : "";
  });

  return blockNormalized.replace(/\\\((.+?)\\\)/g, (_, expression: string) => `$${expression.trim()}$`);
}

export async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(error?.message ?? "Request failed");
  }

  return (await response.json()) as T;
}

export function slugify(value: string) {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "thinktree-project"
  );
}

export function flattenNodes(nodes: TreeNode[]): TreeNode[] {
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

export function serializeTree(nodes: TreeNode[]): ProjectExportNode[] {
  return nodes.map((node) => ({
    key: node.id,
    title: node.title,
    x: node.x,
    y: node.y,
    graphWidth: node.graphWidth,
    graphHeight: node.graphHeight,
    graphShape: normalizeGraphShape(node.graphShape),
    blocks: node.blocks.map((block) => ({
      content: block.content,
      source: block.source
    })),
    children: serializeTree(node.children)
  }));
}

export function serializeGraphEdges(graphEdges: GraphEdgeRecord[]): ProjectExportGraphEdge[] {
  return graphEdges.map((edge) => ({
    sourceKey: edge.sourceNodeId,
    targetKey: edge.targetNodeId,
    relationType: edge.relationType,
    direction: edge.direction,
    label: edge.label
  }));
}

export function buildOutlineEntries(nodes: TreeNode[], parentPath = "", depth = 0): OutlineEntry[] {
  return nodes.flatMap((node, index) => {
    const path = parentPath ? `${parentPath}.${index + 1}` : `${index + 1}`;
    return [{ node, path, depth }, ...buildOutlineEntries(node.children, path, depth + 1)];
  });
}

export function findAncestorIds(nodes: TreeNode[], targetId: string, trail: string[] = []): string[] | null {
  for (const node of nodes) {
    if (node.id === targetId) {
      return trail;
    }

    const childMatch = findAncestorIds(node.children, targetId, [...trail, node.id]);
    if (childMatch) {
      return childMatch;
    }
  }

  return null;
}

function collectMaxWidthByDepth(
  nodes: TreeNode[],
  displayOverrides?: Record<string, GraphNodeDisplay>,
  depth = 0,
  widthByDepth = new Map<number, number>()
) {
  for (const node of nodes) {
    const display = displayOverrides?.[node.id] ?? getNodeDisplaySettings(node);
    widthByDepth.set(depth, Math.max(widthByDepth.get(depth) ?? 0, display.width));
    collectMaxWidthByDepth(node.children, displayOverrides, depth + 1, widthByDepth);
  }

  return widthByDepth;
}

function buildDepthOffsets(widthByDepth: Map<number, number>) {
  const offsets = new Map<number, number>();
  const maxDepth = Math.max(...Array.from(widthByDepth.keys()), 0);
  let cursorX = GRAPH_PADDING_X;

  for (let depth = 0; depth <= maxDepth; depth += 1) {
    offsets.set(depth, cursorX);
    cursorX += (widthByDepth.get(depth) ?? DEFAULT_GRAPH_NODE_WIDTH) + GRAPH_HORIZONTAL_GAP;
  }

  return offsets;
}

function buildAutoTreePositions(nodes: TreeNode[], displayOverrides?: Record<string, GraphNodeDisplay>) {
  const positions: Record<string, GraphPoint> = {};
  const widthByDepth = collectMaxWidthByDepth(nodes, displayOverrides);
  const xOffsets = buildDepthOffsets(widthByDepth);
  let cursorY = GRAPH_PADDING_Y;

  const visit = (node: TreeNode, depth: number): number => {
    const display = displayOverrides?.[node.id] ?? getNodeDisplaySettings(node);
    let centerY: number;

    if (!node.children.length) {
      centerY = cursorY + display.height / 2;
      cursorY += display.height + GRAPH_VERTICAL_GAP;
    } else {
      const childCenters = node.children.map((child) => visit(child, depth + 1));
      centerY = childCenters.reduce((sum, value) => sum + value, 0) / childCenters.length;
    }

    positions[node.id] = {
      x: xOffsets.get(depth) ?? GRAPH_PADDING_X,
      y: centerY - display.height / 2
    };

    return centerY;
  };

  nodes.forEach((root, index) => {
    visit(root, 0);
    if (index < nodes.length - 1) {
      cursorY += GRAPH_VERTICAL_GAP;
    }
  });

  return positions;
}

function buildEdgePath(sourceCard: GraphCard, targetCard: GraphCard) {
  const startX = sourceCard.x + sourceCard.width;
  const startY = sourceCard.y + sourceCard.height / 2;
  const endX = targetCard.x;
  const endY = targetCard.y + targetCard.height / 2;
  const midX = startX + (endX - startX) / 2;

  return {
    d: `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`,
    midpoint: {
      x: midX,
      y: (startY + endY) / 2
    }
  };
}

function getEvidenceAnchorIds(evidence: EvidenceRecord, nodeCardMap: Map<string, GraphCard>) {
  const seen = new Set<string>();
  const sortedLinks = [...evidence.links].sort((left, right) => {
    const leftKey = left.nodePath ?? left.nodeTitle ?? left.nodeId;
    const rightKey = right.nodePath ?? right.nodeTitle ?? right.nodeId;
    return leftKey.localeCompare(rightKey);
  });

  const anchorIds: string[] = [];
  for (const link of sortedLinks) {
    if (seen.has(link.nodeId) || !nodeCardMap.has(link.nodeId)) {
      continue;
    }
    seen.add(link.nodeId);
    anchorIds.push(link.nodeId);
  }

  return anchorIds;
}

function buildEvidenceProjection({
  evidences,
  nodeCards,
  activeNodeId,
  selectedEvidenceId,
  positionOverrides
}: {
  evidences: EvidenceRecord[];
  nodeCards: GraphCard[];
  activeNodeId: string | null;
  selectedEvidenceId: string | null;
  positionOverrides?: Record<string, GraphPoint>;
}) {
  const nodeCardMap = new Map(nodeCards.map((card) => [card.id, card]));
  const grouped = new Map<string, Array<{ evidence: EvidenceRecord; anchorIds: string[] }>>();

  const orderedEvidence = evidences
    .map((evidence) => ({ evidence, anchorIds: getEvidenceAnchorIds(evidence, nodeCardMap) }))
    .filter((item) => item.anchorIds.length > 0)
    .sort((left, right) => {
      const leftPath = left.evidence.links.find((link) => link.nodeId === left.anchorIds[0])?.nodePath ?? left.evidence.title;
      const rightPath = right.evidence.links.find((link) => link.nodeId === right.anchorIds[0])?.nodePath ?? right.evidence.title;
      return leftPath.localeCompare(rightPath) || left.evidence.title.localeCompare(right.evidence.title);
    });

  for (const item of orderedEvidence) {
    const primaryAnchorId = item.anchorIds[0];
    const bucket = grouped.get(primaryAnchorId) ?? [];
    bucket.push(item);
    grouped.set(primaryAnchorId, bucket);
  }

  const cards: GraphCard[] = [];
  const edges: GraphRenderableEdge[] = [];

  for (const [primaryAnchorId, items] of grouped) {
    const primaryCard = nodeCardMap.get(primaryAnchorId);
    if (!primaryCard) {
      continue;
    }

    items.forEach((item, index) => {
      const anchorCards = item.anchorIds
        .map((anchorId) => nodeCardMap.get(anchorId) ?? null)
        .filter((card): card is GraphCard => Boolean(card));
      if (!anchorCards.length) {
        return;
      }

      const columnIndex = Math.floor(index / EVIDENCE_COLUMN_LIMIT);
      const rowIndex = index % EVIDENCE_COLUMN_LIMIT;
      const itemsRemaining = items.length - columnIndex * EVIDENCE_COLUMN_LIMIT;
      const rowsInColumn = Math.min(EVIDENCE_COLUMN_LIMIT, itemsRemaining);
      const averageAnchorY = anchorCards.reduce((sum, card) => sum + card.y + card.height / 2, 0) / anchorCards.length;
      const highestAnchorX = Math.max(...anchorCards.map((card) => card.x + card.width));
      const startY = averageAnchorY - (rowsInColumn * EVIDENCE_CARD_HEIGHT + (rowsInColumn - 1) * EVIDENCE_ROW_GAP) / 2;
      const cardX = highestAnchorX + EVIDENCE_OFFSET_X + columnIndex * (EVIDENCE_CARD_WIDTH + EVIDENCE_COLUMN_GAP);
      const cardY = startY + rowIndex * (EVIDENCE_CARD_HEIGHT + EVIDENCE_ROW_GAP);
      const position =
        positionOverrides?.[item.evidence.id] ??
        (typeof item.evidence.x === "number" && typeof item.evidence.y === "number"
          ? { x: item.evidence.x, y: item.evidence.y }
          : { x: cardX, y: cardY });
      const primaryLink = item.evidence.links.find((link) => link.nodeId === primaryAnchorId) ?? item.evidence.links[0] ?? null;
      const evidenceCard: GraphCard = {
        id: item.evidence.id,
        kind: "evidence",
        title: item.evidence.title,
        path: primaryLink?.nodePath ? "Ev " + primaryLink.nodePath : "Evidence",
        depth: Math.max(...anchorCards.map((card) => card.depth)) + 1,
        x: position.x,
        y: position.y,
        width: EVIDENCE_CARD_WIDTH,
        height: EVIDENCE_CARD_HEIGHT,
        shape: "square",
        parentId: null,
        blockCount: 0,
        childrenCount: 0,
        linkedNodeCount: item.evidence.linkedNodeCount,
        evidenceKind: item.evidence.kind,
        storageMode: item.evidence.storageMode,
        fileExists: item.evidence.fileExists,
        active: item.evidence.id === selectedEvidenceId,
        pending: false,
        draggable: true
      };

      cards.push(evidenceCard);

      for (const link of item.evidence.links) {
        const sourceCard = nodeCardMap.get(link.nodeId);
        if (!sourceCard) {
          continue;
        }
        const path = buildEdgePath(sourceCard, evidenceCard);
        edges.push({
          id: "evidence-" + link.id,
          sourceNodeId: sourceCard.id,
          targetNodeId: evidenceCard.id,
          relationType: link.role,
          direction: "forward",
          label: link.role,
          variant: "evidence",
          d: path.d,
          active:
            item.evidence.id === selectedEvidenceId ||
            link.nodeId === activeNodeId ||
            item.evidence.links.some((evidenceLink) => evidenceLink.nodeId === activeNodeId),
          selectable: false,
          midpoint: path.midpoint
        });
      }
    });
  }

  return { cards, edges };
}

export function buildGraphScene({
  tree,
  outlineLookup,
  graphEdges,
  evidences = [],
  activeNodeId,
  selectedEdgeId,
  selectedEvidenceId,
  pendingConnectionSourceId,
  positionOverrides,
  displayOverrides,
  showEvidence = true
}: {
  tree: TreeNode[];
  outlineLookup: Map<string, OutlineEntry>;
  graphEdges: GraphEdgeRecord[];
  evidences?: EvidenceRecord[];
  activeNodeId: string | null;
  selectedEdgeId: string | null;
  selectedEvidenceId: string | null;
  pendingConnectionSourceId: string | null;
  positionOverrides?: Record<string, GraphPoint>;
  displayOverrides?: Record<string, GraphNodeDisplay>;
  showEvidence?: boolean;
}) {
  const autoPositions = buildAutoTreePositions(tree, displayOverrides);
  const flatNodes = flattenNodes(tree);

  const nodeCards: GraphCard[] = flatNodes.map((node) => {
    const display = displayOverrides?.[node.id] ?? getNodeDisplaySettings(node);
    const explicitPosition = positionOverrides?.[node.id];
    const storedPosition =
      typeof node.x === "number" && typeof node.y === "number"
        ? { x: node.x, y: node.y }
        : undefined;
    const position = explicitPosition ?? storedPosition ?? autoPositions[node.id] ?? { x: 0, y: 0 };
    const outline = outlineLookup.get(node.id);

    return {
      id: node.id,
      kind: "node",
      title: node.title,
      path: outline?.path ?? node.title,
      depth: outline?.depth ?? 0,
      x: position.x,
      y: position.y,
      width: display.width,
      height: display.height,
      shape: display.shape,
      parentId: node.parentId,
      blockCount: node.blocks.length,
      childrenCount: node.children.length,
      linkedNodeCount: 0,
      evidenceKind: null,
      storageMode: null,
      fileExists: null,
      active: node.id === activeNodeId,
      pending: node.id === pendingConnectionSourceId,
      draggable: true
    };
  });

  const nodeCardMap = new Map(nodeCards.map((card) => [card.id, card]));
  const treeEdges: GraphRenderableEdge[] = [];
  const semanticEdges: GraphRenderableEdge[] = [];

  for (const card of nodeCards) {
    if (!card.parentId) {
      continue;
    }

    const parentCard = nodeCardMap.get(card.parentId);
    if (!parentCard) {
      continue;
    }

    const path = buildEdgePath(parentCard, card);
    treeEdges.push({
      id: "tree-" + parentCard.id + "-" + card.id,
      sourceNodeId: parentCard.id,
      targetNodeId: card.id,
      relationType: "hierarchy",
      direction: "forward",
      label: null,
      variant: "tree",
      d: path.d,
      active: parentCard.id === activeNodeId || card.id === activeNodeId,
      selectable: false,
      midpoint: path.midpoint
    });
  }

  for (const edge of graphEdges) {
    const sourceCard = nodeCardMap.get(edge.sourceNodeId);
    const targetCard = nodeCardMap.get(edge.targetNodeId);
    if (!sourceCard || !targetCard) {
      continue;
    }

    const path = buildEdgePath(sourceCard, targetCard);
    semanticEdges.push({
      id: edge.id,
      sourceNodeId: edge.sourceNodeId,
      targetNodeId: edge.targetNodeId,
      relationType: edge.relationType,
      direction: edge.direction,
      label: edge.label,
      variant: "graph",
      d: path.d,
      active:
        edge.id === selectedEdgeId ||
        edge.sourceNodeId === activeNodeId ||
        edge.targetNodeId === activeNodeId,
      selectable: true,
      midpoint: path.midpoint
    });
  }

  const evidenceProjection = showEvidence
    ? buildEvidenceProjection({
        evidences,
        nodeCards,
        activeNodeId,
        selectedEvidenceId,
        positionOverrides
      })
    : { cards: [], edges: [] };

  const cards = [...nodeCards, ...evidenceProjection.cards];
  const allEdges = [...treeEdges, ...semanticEdges, ...evidenceProjection.edges];
  const width =
    Math.max(...cards.map((card) => card.x + card.width), GRAPH_PADDING_X + DEFAULT_GRAPH_NODE_WIDTH) + GRAPH_PADDING_X;
  const height =
    Math.max(...cards.map((card) => card.y + card.height), GRAPH_PADDING_Y + DEFAULT_GRAPH_NODE_HEIGHT) + GRAPH_PADDING_Y;

  return {
    cards,
    edges: allEdges,
    width,
    height,
    minX: GRAPH_MIN_X,
    minY: GRAPH_MIN_Y
  };
}

