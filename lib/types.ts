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
export type ChatProviderKey = "mock" | "ollama" | "openai-compatible";
export type SessionScopeMode = "node" | "node+graph" | "project";
export type SessionStatus = "active" | "archived";
export type MessageRole = "system" | "user" | "assistant";
export type SessionArtifactKind = "note" | "summary" | "question" | "equation" | "insight";
export type SessionArtifactStatus = "virtual" | "promoted" | "discarded";
export type EvidenceKind = "file_ref" | "path_ref" | "imported_material" | "chat_excerpt" | "external_link";
export type EvidenceLinkRole = "supports" | "context" | "reference" | "derived";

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

export type MessageRecord = {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  providerKey: ChatProviderKey | null;
  providerName: string | null;
  metadata: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SessionArtifactRecord = {
  id: string;
  sessionId: string;
  sourceMessageId: string | null;
  nodeId: string | null;
  title: string;
  content: string;
  kind: SessionArtifactKind | string;
  status: SessionArtifactStatus | string;
  createdAt: string;
  updatedAt: string;
};

export type EvidenceLinkRecord = {
  id: string;
  nodeId: string;
  evidenceId: string;
  role: EvidenceLinkRole | string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  nodeTitle: string | null;
  nodePath: string | null;
};

export type EvidenceRecord = {
  id: string;
  projectId: string;
  title: string;
  kind: EvidenceKind | string;
  content: string;
  sourcePath: string | null;
  sourceUrl: string | null;
  mimeType: string | null;
  metadata: string | null;
  createdAt: string;
  updatedAt: string;
  linkedNodeCount: number;
  links: EvidenceLinkRecord[];
};

export type ToolContextNodeRecord = {
  id: string;
  title: string;
  path: string;
  excerpt: string;
};

export type ToolContextRelationRecord = ToolContextNodeRecord & {
  relationType: string;
  direction: string;
  label: string | null;
};

export type ToolContextEvidenceRecord = {
  id: string;
  title: string;
  kind: EvidenceKind | string;
  excerpt: string;
  sourcePath: string | null;
  sourceUrl: string | null;
  linkedNodeCount: number;
};

export type ToolNodeSearchResult = {
  nodeId: string;
  title: string;
  path: string;
  excerpt: string;
  matchIn: "title" | "block" | "both";
};

export type ToolTreeNodeRecord = {
  id: string;
  title: string;
  path: string;
  parentId: string | null;
  order: number;
  excerpt: string;
  blockCount: number;
  childCount: number;
  x: number | null;
  y: number | null;
  graphWidth: number | null;
  graphHeight: number | null;
  graphShape: GraphNodeShape;
};

export type ToolProjectContextResponse = {
  projectId: string;
  projectTitle: string;
  scopeMode: SessionScopeMode;
  anchorNode: ToolContextNodeRecord | null;
  ancestors: ToolContextNodeRecord[];
  descendants: ToolContextNodeRecord[];
  relatedNodes: ToolContextRelationRecord[];
  evidence: ToolContextEvidenceRecord[];
  promptContext: string;
  stats: {
    nodeCount: number;
    edgeCount: number;
    evidenceCount: number;
    ancestorCount: number;
    descendantCount: number;
    relatedCount: number;
  };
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

export type SessionSummary = {
  id: string;
  projectId: string;
  primaryNodeId: string | null;
  title: string;
  providerKey: ChatProviderKey;
  scopeMode: SessionScopeMode;
  status: SessionStatus | string;
  retrievedContext: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  artifactCount: number;
  latestMessagePreview: string | null;
};

export type SessionDetail = SessionSummary & {
  messages: MessageRecord[];
  artifacts: SessionArtifactRecord[];
};

export type ProjectTreeResponse = {
  id: string;
  title: string;
  tree: TreeNode[];
  graphEdges: GraphEdgeRecord[];
};

export type ToolProjectTreeResponse = {
  projectId: string;
  projectTitle: string;
  tree: TreeNode[];
  nodes: ToolTreeNodeRecord[];
  graphEdges: GraphEdgeRecord[];
  stats: {
    nodeCount: number;
    edgeCount: number;
  };
};