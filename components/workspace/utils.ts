import type { GraphEdgeDirection, GraphEdgeRecord, GraphNodeShape, TreeNode } from "@/lib/types";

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
  active: boolean;
  pending: boolean;
};

export type GraphRenderableEdge = {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  relationType: string;
  direction: GraphEdgeDirection;
  label: string | null;
  variant: "tree" | "graph";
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

export function buildGraphScene({
  tree,
  outlineLookup,
  graphEdges,
  activeNodeId,
  selectedEdgeId,
  pendingConnectionSourceId,
  positionOverrides,
  displayOverrides
}: {
  tree: TreeNode[];
  outlineLookup: Map<string, OutlineEntry>;
  graphEdges: GraphEdgeRecord[];
  activeNodeId: string | null;
  selectedEdgeId: string | null;
  pendingConnectionSourceId: string | null;
  positionOverrides?: Record<string, GraphPoint>;
  displayOverrides?: Record<string, GraphNodeDisplay>;
}) {
  const autoPositions = buildAutoTreePositions(tree, displayOverrides);
  const flatNodes = flattenNodes(tree);

  const cards: GraphCard[] = flatNodes.map((node) => {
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
      active: node.id === activeNodeId,
      pending: node.id === pendingConnectionSourceId
    };
  });

  const cardMap = new Map(cards.map((card) => [card.id, card]));
  const treeEdges: GraphRenderableEdge[] = [];
  const semanticEdges: GraphRenderableEdge[] = [];

  for (const card of cards) {
    if (!card.parentId) {
      continue;
    }

    const parentCard = cardMap.get(card.parentId);
    if (!parentCard) {
      continue;
    }

    const path = buildEdgePath(parentCard, card);
    treeEdges.push({
      id: `tree-${parentCard.id}-${card.id}`,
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
    const sourceCard = cardMap.get(edge.sourceNodeId);
    const targetCard = cardMap.get(edge.targetNodeId);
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

  const allEdges = [...treeEdges, ...semanticEdges];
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
