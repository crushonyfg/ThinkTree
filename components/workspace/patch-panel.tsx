"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Check, Eye, FileJson, Plus, RefreshCw, Trash2, X } from "lucide-react";
import type { EvidenceRecord, GraphEdgeRecord, PatchProposalDetail, PatchProposalSummary, TreeNode } from "@/lib/types";

type DraftOperation = {
  entityType: string;
  actionType: string;
  targetId: string | null;
  payload: unknown;
};

type ReviewOperation = {
  id: string;
  entityType: string;
  actionType: string;
  targetId: string | null;
  payload: unknown;
};

type ReviewCard = {
  title: string;
  location: string | null;
  before: string | null;
  after: string | null;
  meta: string[];
  rawPayload: unknown;
};

type ReviewModel = {
  mode: "draft" | "proposal";
  title: string;
  summary: string | null;
  status: string;
  sourceType: string;
  createdAt: string | null;
  updatedAt: string | null;
  operations: ReviewOperation[];
};

type NodeLookupRecord = {
  id: string;
  title: string;
  path: string;
  blocks: Array<{ id: string; content: string; source: string }>;
};

type BlockLookupRecord = {
  id: string;
  nodeId: string;
  nodeTitle: string;
  nodePath: string;
  content: string;
  source: string;
};

function formatTimestamp(value: string | null) {
  if (!value) {
    return null;
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatStatus(value: string) {
  return value.replace(/_/g, " ");
}

function clipText(value: string, max = 170) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return null;
  }
  if (normalized.length <= max) {
    return normalized;
  }
  return `${normalized.slice(0, max - 3).trimEnd()}...`;
}

function safeStringify(value: unknown) {
  return JSON.stringify(value, null, 2);
}

function getString(value: unknown) {
  return typeof value === "string" ? value : null;
}

function getObject(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function flattenTree(nodes: TreeNode[], parentPath = "", nodeMap = new Map<string, NodeLookupRecord>(), blockMap = new Map<string, BlockLookupRecord>()) {
  nodes.forEach((node, index) => {
    const path = parentPath ? `${parentPath}.${index + 1}` : `${index + 1}`;
    nodeMap.set(node.id, {
      id: node.id,
      title: node.title,
      path,
      blocks: node.blocks.map((block) => ({
        id: block.id,
        content: block.content,
        source: block.source
      }))
    });

    node.blocks.forEach((block) => {
      blockMap.set(block.id, {
        id: block.id,
        nodeId: node.id,
        nodeTitle: node.title,
        nodePath: path,
        content: block.content,
        source: block.source
      });
    });

    flattenTree(node.children, path, nodeMap, blockMap);
  });

  return { nodeMap, blockMap };
}

function normalizeDraftOperations(operationsText: string) {
  const parsed = JSON.parse(operationsText) as Array<{
    entityType?: string;
    actionType?: string;
    targetId?: string | null;
    payload?: unknown;
  }>;

  if (!Array.isArray(parsed) || !parsed.length) {
    throw new Error("Operations JSON must be a non-empty array.");
  }

  return parsed.map((operation, index) => ({
    id: `draft-${index}`,
    entityType: operation.entityType?.trim() || "node",
    actionType: operation.actionType?.trim() || "create",
    targetId: operation.targetId ?? null,
    payload: operation.payload ?? {}
  }));
}

function buildImpactSummary(operations: ReviewOperation[]) {
  const counts = {
    nodeCreate: 0,
    nodeUpdate: 0,
    nodeDelete: 0,
    blockChange: 0,
    relationChange: 0,
    evidenceChange: 0,
    evidenceLinkChange: 0
  };

  for (const operation of operations) {
    if (operation.entityType === "node") {
      if (operation.actionType === "create") {
        counts.nodeCreate += 1;
      } else if (operation.actionType === "delete") {
        counts.nodeDelete += 1;
      } else {
        counts.nodeUpdate += 1;
      }
      continue;
    }

    if (operation.entityType === "block") {
      counts.blockChange += 1;
      continue;
    }

    if (operation.entityType === "graph_edge") {
      counts.relationChange += 1;
      continue;
    }

    if (operation.entityType === "evidence") {
      counts.evidenceChange += 1;
      continue;
    }

    counts.evidenceLinkChange += 1;
  }

  return [
    counts.nodeCreate ? { label: "nodes added", value: counts.nodeCreate, tone: "add" as const } : null,
    counts.nodeUpdate ? { label: "nodes updated", value: counts.nodeUpdate, tone: "edit" as const } : null,
    counts.nodeDelete ? { label: "nodes removed", value: counts.nodeDelete, tone: "delete" as const } : null,
    counts.blockChange ? { label: "block edits", value: counts.blockChange, tone: "edit" as const } : null,
    counts.relationChange ? { label: "relation changes", value: counts.relationChange, tone: "add" as const } : null,
    counts.evidenceChange ? { label: "evidence changes", value: counts.evidenceChange, tone: "add" as const } : null,
    counts.evidenceLinkChange ? { label: "evidence links", value: counts.evidenceLinkChange, tone: "add" as const } : null
  ].filter((item): item is { label: string; value: number; tone: "add" | "edit" | "delete" } => Boolean(item));
}

function describeOperation(
  operation: ReviewOperation,
  nodeMap: Map<string, NodeLookupRecord>,
  blockMap: Map<string, BlockLookupRecord>,
  edgeMap: Map<string, GraphEdgeRecord>,
  evidenceMap: Map<string, EvidenceRecord>
): ReviewCard {
  const payload = getObject(operation.payload) ?? {};

  if (operation.entityType === "node") {
    if (operation.actionType === "create") {
      const parentId = getString(payload.parentId);
      const parentNode = parentId ? nodeMap.get(parentId) ?? null : null;
      const blocks = Array.isArray(payload.blocks) ? payload.blocks : [];
      const firstBlock = getObject(blocks[0]);
      return {
        title: `Create node \"${getString(payload.title) ?? "New Node"}\"`,
        location: parentNode ? `Under ${parentNode.path} ${parentNode.title}` : "Create at root level",
        before: null,
        after: clipText(getString(firstBlock?.content) ?? "") ?? "A new node will be created.",
        meta: ["node", "create"],
        rawPayload: operation.payload
      };
    }

    const targetNode = operation.targetId ? nodeMap.get(operation.targetId) ?? null : null;
    if (operation.actionType === "delete") {
      return {
        title: `Delete node \"${targetNode?.title ?? operation.targetId ?? "unknown"}\"`,
        location: targetNode ? `${targetNode.path} ${targetNode.title}` : operation.targetId,
        before: targetNode ? clipText(targetNode.blocks.map((block) => block.content).join("\n\n")) : null,
        after: "This node and its descendants will be removed.",
        meta: ["node", "delete"],
        rawPayload: operation.payload
      };
    }

    const changedKeys = Object.keys(payload);
    return {
      title: `Update node \"${targetNode?.title ?? operation.targetId ?? "unknown"}\"`,
      location: targetNode ? `${targetNode.path} ${targetNode.title}` : operation.targetId,
      before: targetNode ? clipText(targetNode.blocks.map((block) => block.content).join("\n\n")) : null,
      after:
        getString(payload.title)
          ? `Renamed to ${getString(payload.title)}`
          : changedKeys.length
            ? `Fields changed: ${changedKeys.join(", ")}`
            : "Node properties will be updated.",
      meta: ["node", "update"],
      rawPayload: operation.payload
    };
  }

  if (operation.entityType === "block") {
    if (operation.actionType === "create") {
      const nodeId = getString(payload.nodeId);
      const node = nodeId ? nodeMap.get(nodeId) ?? null : null;
      return {
        title: `Create block in \"${node?.title ?? nodeId ?? "unknown node"}\"`,
        location: node ? `${node.path} ${node.title}` : nodeId,
        before: null,
        after: clipText(getString(payload.content) ?? "") ?? "A new block will be inserted.",
        meta: ["block", "create"],
        rawPayload: operation.payload
      };
    }

    const block = operation.targetId ? blockMap.get(operation.targetId) ?? null : null;
    if (operation.actionType === "delete") {
      return {
        title: `Delete block in \"${block?.nodeTitle ?? operation.targetId ?? "unknown block"}\"`,
        location: block ? `${block.nodePath} ${block.nodeTitle}` : operation.targetId,
        before: block ? clipText(block.content) : null,
        after: "This block will be removed.",
        meta: ["block", "delete"],
        rawPayload: operation.payload
      };
    }

    return {
      title: `Update block in \"${block?.nodeTitle ?? operation.targetId ?? "unknown block"}\"`,
      location: block ? `${block.nodePath} ${block.nodeTitle}` : operation.targetId,
      before: block ? clipText(block.content) : null,
      after: clipText(getString(payload.content) ?? "") ?? "Block metadata will be updated.",
      meta: ["block", "update"],
      rawPayload: operation.payload
    };
  }

  if (operation.entityType === "graph_edge") {
    const existingEdge = operation.targetId ? edgeMap.get(operation.targetId) ?? null : null;
    const sourceNode = existingEdge
      ? nodeMap.get(existingEdge.sourceNodeId) ?? null
      : getString(payload.sourceNodeId)
        ? nodeMap.get(getString(payload.sourceNodeId) as string) ?? null
        : null;
    const targetNode = existingEdge
      ? nodeMap.get(existingEdge.targetNodeId) ?? null
      : getString(payload.targetNodeId)
        ? nodeMap.get(getString(payload.targetNodeId) as string) ?? null
        : null;
    const relationType = getString(payload.relationType) ?? existingEdge?.relationType ?? "related";
    return {
      title:
        operation.actionType === "create"
          ? `Add ${relationType} relation`
          : operation.actionType === "delete"
            ? `Delete ${relationType} relation`
            : `Update ${relationType} relation`,
      location: `${sourceNode ? `${sourceNode.path} ${sourceNode.title}` : existingEdge?.sourceNodeId ?? getString(payload.sourceNodeId) ?? "?"} -> ${targetNode ? `${targetNode.path} ${targetNode.title}` : existingEdge?.targetNodeId ?? getString(payload.targetNodeId) ?? "?"}`,
      before: existingEdge ? `${existingEdge.relationType} (${existingEdge.direction})` : null,
      after: `${relationType} (${getString(payload.direction) ?? existingEdge?.direction ?? "bidirectional"})`,
      meta: ["relation", operation.actionType],
      rawPayload: operation.payload
    };
  }

  if (operation.entityType === "evidence") {
    const evidence = operation.targetId ? evidenceMap.get(operation.targetId) ?? null : null;
    const evidenceTitle = getString(payload.title) ?? evidence?.title ?? operation.targetId ?? "unknown evidence";
    return {
      title:
        operation.actionType === "create"
          ? `Create evidence \"${evidenceTitle}\"`
          : operation.actionType === "delete"
            ? `Delete evidence \"${evidenceTitle}\"`
            : `Update evidence \"${evidenceTitle}\"`,
      location: evidence?.sourcePath ?? evidence?.sourceUrl ?? getString(payload.sourcePath) ?? getString(payload.sourceUrl),
      before: evidence ? clipText(evidence.content) : null,
      after: clipText(getString(payload.content) ?? "") ?? "Evidence metadata will be updated.",
      meta: ["evidence", operation.actionType],
      rawPayload: operation.payload
    };
  }

  const node = getString(payload.nodeId) ? nodeMap.get(getString(payload.nodeId) as string) ?? null : null;
  const evidence = getString(payload.evidenceId) ? evidenceMap.get(getString(payload.evidenceId) as string) ?? null : null;
  return {
    title: `${operation.actionType === "attach" ? "Attach" : "Detach"} evidence \"${evidence?.title ?? getString(payload.evidenceId) ?? "unknown evidence"}\"`,
    location: node ? `${node.path} ${node.title}` : getString(payload.nodeId),
    before: null,
    after: getString(payload.role) ? `Role: ${getString(payload.role)}` : null,
    meta: ["evidence link", operation.actionType],
    rawPayload: operation.payload
  };
}

export function PatchPanel({
  projectId,
  activeNodeId,
  activeNodePath,
  tree,
  graphEdges,
  projectEvidence,
  proposals,
  activeProposal,
  busy,
  error,
  onRefresh,
  onSelectProposal,
  onCreateProposal,
  onCreateAndApplyProposal,
  onApplyProposal,
  onRejectProposal,
  onDeleteProposal
}: {
  projectId: string | null;
  activeNodeId: string | null;
  activeNodePath: string | null;
  tree: TreeNode[];
  graphEdges: GraphEdgeRecord[];
  projectEvidence: EvidenceRecord[];
  proposals: PatchProposalSummary[];
  activeProposal: PatchProposalDetail | null;
  busy: boolean;
  error: string | null;
  onRefresh: () => void;
  onSelectProposal: (proposalId: string | null) => void;
  onCreateProposal: (input: {
    title: string;
    summary: string;
    operations: DraftOperation[];
  }) => Promise<string | null>;
  onCreateAndApplyProposal: (input: {
    title: string;
    summary: string;
    operations: DraftOperation[];
  }) => Promise<boolean>;
  onApplyProposal: (proposalId: string) => Promise<boolean>;
  onRejectProposal: (proposalId: string) => Promise<boolean>;
  onDeleteProposal: (proposalId: string) => Promise<boolean>;
}) {
  const [draftTitle, setDraftTitle] = useState("New Patch Proposal");
  const [draftSummary, setDraftSummary] = useState("");
  const [operationsText, setOperationsText] = useState("[]");
  const [localError, setLocalError] = useState<string | null>(null);
  const [showJsonEditor, setShowJsonEditor] = useState(true);

  useEffect(() => {
    const example = activeNodeId
      ? [
          {
            entityType: "node",
            actionType: "create",
            payload: {
              parentId: activeNodeId,
              title: "Proposed child node",
              blocks: [
                {
                  content: "Drafted from direct review mode.",
                  source: "patch"
                }
              ]
            }
          }
        ]
      : [
          {
            entityType: "node",
            actionType: "create",
            payload: {
              parentId: null,
              title: "Proposed root node",
              blocks: [
                {
                  content: "Drafted from direct review mode.",
                  source: "patch"
                }
              ]
            }
          }
        ];
    setOperationsText(JSON.stringify(example, null, 2));
  }, [activeNodeId]);

  const { nodeMap, blockMap } = useMemo(() => flattenTree(tree), [tree]);
  const edgeMap = useMemo(() => new Map(graphEdges.map((edge) => [edge.id, edge])), [graphEdges]);
  const evidenceMap = useMemo(() => new Map(projectEvidence.map((evidence) => [evidence.id, evidence])), [projectEvidence]);

  const parsedDraft = useMemo(() => {
    try {
      return {
        operations: normalizeDraftOperations(operationsText),
        error: null as string | null
      };
    } catch (parseError) {
      return {
        operations: null,
        error: parseError instanceof Error ? parseError.message : "Invalid operations JSON."
      };
    }
  }, [operationsText]);

  useEffect(() => {
    setLocalError(parsedDraft.error);
  }, [parsedDraft.error]);

  const draftReview = useMemo<ReviewModel | null>(() => {
    if (!parsedDraft.operations?.length) {
      return null;
    }
    return {
      mode: "draft",
      title: draftTitle.trim() || "Direct Review Draft",
      summary: draftSummary.trim() || null,
      status: "draft review",
      sourceType: "manual",
      createdAt: null,
      updatedAt: null,
      operations: parsedDraft.operations
    };
  }, [draftSummary, draftTitle, parsedDraft.operations]);

  const reviewModel: ReviewModel | null = activeProposal
    ? {
        mode: "proposal",
        title: activeProposal.title,
        summary: activeProposal.summary,
        status: activeProposal.status,
        sourceType: activeProposal.sourceType,
        createdAt: activeProposal.createdAt,
        updatedAt: activeProposal.updatedAt,
        operations: activeProposal.operations.map((operation) => ({
          id: operation.id,
          entityType: operation.entityType,
          actionType: operation.actionType,
          targetId: operation.targetId,
          payload: operation.payload
        }))
      }
    : draftReview;

  const impactSummary = useMemo(
    () => (reviewModel ? buildImpactSummary(reviewModel.operations) : []),
    [reviewModel]
  );

  const reviewCards = useMemo(
    () =>
      reviewModel
        ? reviewModel.operations.map((operation) =>
            describeOperation(operation, nodeMap, blockMap, edgeMap, evidenceMap)
          )
        : [],
    [blockMap, edgeMap, evidenceMap, nodeMap, reviewModel]
  );

  const handleSaveToQueue = async () => {
    if (!projectId || !parsedDraft.operations?.length) {
      setLocalError(projectId ? "Build a valid draft before saving it to the queue." : "Select a project first.");
      return;
    }
    setLocalError(null);
    await onCreateProposal({
      title: draftTitle,
      summary: draftSummary,
      operations: parsedDraft.operations.map((operation) => ({
        entityType: operation.entityType,
        actionType: operation.actionType,
        targetId: operation.targetId,
        payload: operation.payload
      }))
    });
  };

  const handleApplyDraft = async () => {
    if (!projectId || !parsedDraft.operations?.length) {
      setLocalError(projectId ? "Build a valid draft before applying it." : "Select a project first.");
      return;
    }
    setLocalError(null);
    await onCreateAndApplyProposal({
      title: draftTitle,
      summary: draftSummary,
      operations: parsedDraft.operations.map((operation) => ({
        entityType: operation.entityType,
        actionType: operation.actionType,
        targetId: operation.targetId,
        payload: operation.payload
      }))
    });
  };

  return (
    <div className="grid min-h-0 flex-1 gap-4 p-4 xl:grid-cols-[minmax(360px,0.96fr)_minmax(0,1.04fr)]">
      <div className="scrollbar-thin flex min-h-0 flex-col gap-4 overflow-auto pr-1">
        <div className="rounded-[24px] border border-white bg-white/82 p-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Direct Review Draft</p>
              <p className="mt-1 text-sm text-ink/58">
                Draft a patch and review it immediately. Current node anchor: {activeNodePath ?? "none selected"}.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowJsonEditor((current) => !current)}
                className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
              >
                <FileJson size={15} />
                {showJsonEditor ? "Hide JSON" : "Show JSON"}
              </button>
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
              >
                <RefreshCw size={15} />
                Refresh
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <input
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              placeholder="Patch title"
              className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
            />
            <textarea
              value={draftSummary}
              onChange={(event) => setDraftSummary(event.target.value)}
              placeholder="Optional patch summary"
              className="min-h-[84px] w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm leading-7 text-ink outline-none transition focus:border-pine"
            />

            {showJsonEditor ? (
              <label className="block text-xs text-ink/55">
                <span className="mb-2 block uppercase tracking-[0.16em]">Operations JSON</span>
                <textarea
                  value={operationsText}
                  onChange={(event) => setOperationsText(event.target.value)}
                  className="min-h-[240px] w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 font-mono text-[12px] leading-6 text-ink outline-none transition focus:border-pine"
                />
              </label>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectProposal(null)}
                className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-4 py-2 text-sm text-pine hover:border-pine"
              >
                <Eye size={15} />
                Review Draft
              </button>
              <button
                type="button"
                onClick={() => void handleApplyDraft()}
                disabled={busy || !projectId || !parsedDraft.operations?.length}
                className={clsx(
                  "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
                  busy || !projectId || !parsedDraft.operations?.length
                    ? "bg-ink/12 text-ink/35"
                    : "bg-ink text-white hover:brightness-105"
                )}
              >
                <Check size={15} />
                Apply Draft
              </button>
              <button
                type="button"
                onClick={() => void handleSaveToQueue()}
                disabled={busy || !projectId || !parsedDraft.operations?.length}
                className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-4 py-2 text-sm text-pine hover:border-pine disabled:border-moss/15 disabled:text-ink/35"
              >
                <Plus size={15} />
                Save To Queue
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-[24px] border border-white bg-white/82 p-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Review Queue</p>
            <span className="text-[11px] uppercase tracking-[0.14em] text-ink/45">{proposals.length} proposal(s)</span>
          </div>
          <div className="mt-3 space-y-3">
            {proposals.length ? (
              proposals.map((proposal) => (
                <div
                  key={proposal.id}
                  className={clsx(
                    "rounded-[20px] border p-4 transition",
                    activeProposal?.id === proposal.id
                      ? "border-pine bg-pine/10"
                      : "border-moss/16 bg-paper/72 hover:border-pine/40"
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectProposal(proposal.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-ink/45">
                        <span>{formatStatus(proposal.status)}</span>
                        <span>{proposal.sourceType}</span>
                        <span>{proposal.operationCount} operation(s)</span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-ink">{proposal.title}</p>
                      {proposal.summary ? <p className="mt-1 text-xs leading-6 text-ink/58">{proposal.summary}</p> : null}
                      <p className="mt-2 text-[11px] text-ink/45">Updated {formatTimestamp(proposal.updatedAt)}</p>
                    </button>

                    {proposal.status !== "applied" ? (
                      <button
                        type="button"
                        onClick={() => void onDeleteProposal(proposal.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-2 rounded-full border border-moss/20 bg-white px-3 py-2 text-xs text-ink/60 hover:border-signal hover:text-signal disabled:border-moss/15 disabled:text-ink/30"
                        title="Delete proposal"
                      >
                        <Trash2 size={14} />
                        Delete
                      </button>
                    ) : (
                      <span className="rounded-full bg-white px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-ink/40">
                        kept for audit
                      </span>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-[20px] border border-dashed border-moss/25 bg-paper/65 p-4 text-sm text-ink/58">
                No queued patch proposals yet. Direct review mode is now the default path.
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-col rounded-[24px] border border-white bg-white/82 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
        <div className="border-b border-moss/10 px-4 py-3">
          <p className="text-xs uppercase tracking-[0.2em] text-ink/45">{reviewModel?.mode === "draft" ? "Live Draft Review" : "Patch Review"}</p>
          <p className="mt-1 text-sm text-ink/58">
            Review should feel like a PR, not a database log: what changes, where it lands, and what it will look like after apply.
          </p>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-auto px-4 py-4">
          {error || localError ? (
            <div className="mb-4 rounded-2xl border border-signal/20 bg-signal/10 px-4 py-3 text-sm text-signal">
              {error ?? localError}
            </div>
          ) : null}

          {reviewModel ? (
            <div className="space-y-4">
              <div className="rounded-[22px] border border-moss/16 bg-paper/72 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.14em] text-ink/45">
                  <span>{formatStatus(reviewModel.status)}</span>
                  <span>{reviewModel.sourceType}</span>
                  <span>{reviewModel.operations.length} operation(s)</span>
                </div>
                <h3 className="mt-2 text-lg font-semibold text-ink">{reviewModel.title}</h3>
                {reviewModel.summary ? <p className="mt-2 text-sm leading-6 text-ink/62">{reviewModel.summary}</p> : null}
                {(reviewModel.createdAt || reviewModel.updatedAt) ? (
                  <p className="mt-2 text-[11px] text-ink/45">
                    {reviewModel.createdAt ? `Created ${formatTimestamp(reviewModel.createdAt)}` : null}
                    {reviewModel.createdAt && reviewModel.updatedAt ? " | " : null}
                    {reviewModel.updatedAt ? `Updated ${formatTimestamp(reviewModel.updatedAt)}` : null}
                  </p>
                ) : (
                  <p className="mt-2 text-[11px] text-ink/45">This is a live draft review. Applying it will create the underlying patch record automatically.</p>
                )}

                {reviewModel.mode === "proposal" && reviewModel.status === "pending_review" ? (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onApplyProposal(activeProposal!.id)}
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:brightness-105 disabled:bg-ink/12 disabled:text-ink/35"
                    >
                      <Check size={15} />
                      Accept Proposal
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRejectProposal(activeProposal!.id)}
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-full border border-signal/20 bg-white px-4 py-2 text-sm text-signal hover:border-signal disabled:border-moss/15 disabled:text-ink/35"
                    >
                      <X size={15} />
                      Reject Proposal
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="rounded-[22px] border border-moss/16 bg-paper/72 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Impact Summary</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {impactSummary.length ? (
                    impactSummary.map((item) => (
                      <span
                        key={item.label}
                        className={clsx(
                          "rounded-full px-3 py-1.5 text-xs font-medium",
                          item.tone === "delete"
                            ? "bg-signal/12 text-signal"
                            : item.tone === "edit"
                              ? "bg-[#fff1da] text-[#8c6744]"
                              : "bg-pine/10 text-pine"
                        )}
                      >
                        {item.value} {item.label}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-ink/58">No operations to summarize.</span>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {reviewCards.map((card, index) => (
                  <div key={`${reviewModel.mode}-${index}`} className="rounded-[22px] border border-moss/16 bg-paper/72 p-4">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-ink/45">
                      <span>#{index + 1}</span>
                      {card.meta.map((meta) => (
                        <span key={meta}>{meta}</span>
                      ))}
                    </div>
                    <p className="mt-2 text-sm font-semibold text-ink">{card.title}</p>
                    {card.location ? <p className="mt-1 text-xs text-ink/58">Location: {card.location}</p> : null}

                    {(card.before || card.after) ? (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <div className="rounded-2xl border border-moss/14 bg-white px-4 py-3">
                          <p className="text-[11px] uppercase tracking-[0.14em] text-ink/45">Before</p>
                          <p className="mt-2 text-sm leading-6 text-ink/72">{card.before ?? "No previous content."}</p>
                        </div>
                        <div className="rounded-2xl border border-moss/14 bg-white px-4 py-3">
                          <p className="text-[11px] uppercase tracking-[0.14em] text-ink/45">After</p>
                          <p className="mt-2 text-sm leading-6 text-ink/72">{card.after ?? "No rendered preview available."}</p>
                        </div>
                      </div>
                    ) : null}

                    <details className="mt-3 rounded-2xl border border-moss/14 bg-white px-4 py-3">
                      <summary className="cursor-pointer text-xs uppercase tracking-[0.14em] text-ink/45">Raw Patch Payload</summary>
                      <pre className="mt-3 overflow-auto text-[12px] leading-6 text-ink/78">{safeStringify(card.rawPayload)}</pre>
                    </details>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-[22px] border border-dashed border-moss/25 bg-paper/65 p-5 text-sm text-ink/58">
              Build a valid draft on the left or select a queued proposal to review it here.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}





