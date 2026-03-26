export type BlockRecord = {
  id: string;
  nodeId: string;
  content: string;
  source: string;
  createdAt: string;
  updatedAt: string;
};

export type GraphEdgeDirection = "forward" | "bidirectional";
export type GraphNodeShape = "rounded" | "square" | "pill";

export type GraphEdgeRecord = {
  id: string;
  projectId: string;
  sourceNodeId: string;
  targetNodeId: string;
  relationType: string;
  direction: GraphEdgeDirection;
  label: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TreeNode = {
  id: string;
  projectId: string;
  parentId: string | null;
  title: string;
  order: number;
  x: number | null;
  y: number | null;
  graphWidth: number | null;
  graphHeight: number | null;
  graphShape: GraphNodeShape;
  manualEditedAt: string | null;
  createdAt: string;
  updatedAt: string;
  blocks: BlockRecord[];
  children: TreeNode[];
};

export type ProjectSummary = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  _count?: {
    nodes: number;
  };
};

export type ProjectTreeResponse = {
  id: string;
  title: string;
  tree: TreeNode[];
  graphEdges: GraphEdgeRecord[];
};
