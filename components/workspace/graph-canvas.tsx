import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import clsx from "clsx";
import { FileText, Folder, Globe, Quote } from "lucide-react";
import type { EvidenceRecord, GraphEdgeRecord, TreeNode } from "@/lib/types";
import type { GraphCard, GraphInteractionMode, GraphNodeDisplay, GraphPoint, OutlineEntry } from "./utils";
import { buildGraphScene, clampValue } from "./utils";

type DragState = {
  cardId: string;
  cardKind: "node" | "evidence";
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  moved: boolean;
};

type PanState = {
  startClientX: number;
  startClientY: number;
  startScrollLeft: number;
  startScrollTop: number;
  moved: boolean;
};

const MIN_ZOOM = 0.45;
const MAX_ZOOM = 1.85;
const ZOOM_STEP = 0.1;

function getEvidenceIcon(kind: GraphCard["evidenceKind"]) {
  switch (kind) {
    case "path_ref":
      return Folder;
    case "external_link":
      return Globe;
    case "chat_excerpt":
      return Quote;
    default:
      return FileText;
  }
}

function formatEvidenceKind(kind: GraphCard["evidenceKind"]) {
  return (kind ?? "evidence").replace(/_/g, " ");
}

function getEvidenceMeta(card: GraphCard) {
  if (card.storageMode === "managed_file") {
    return card.fileExists ? "managed copy available" : "managed copy missing";
  }
  if (card.storageMode === "external_link") {
    return "external reference";
  }
  if (card.storageMode === "linked_file") {
    return "linked path reference";
  }
  return formatEvidenceKind(card.evidenceKind);
}

export function GraphCanvas({
  tree,
  graphEdges,
  evidences,
  activeNodeId,
  selectedEdgeId,
  selectedEvidenceId,
  pendingConnectionSourceId,
  interactionMode,
  outlineLookup,
  onSelectNode,
  onSelectEvidence,
  onSelectEdge,
  onSetPendingConnectionSource,
  onCreateConnection,
  onPersistNodePosition,
  onPersistEvidencePosition,
  nodeDisplayOverrides,
  containerRef,
  showEvidence
}: {
  tree: TreeNode[];
  graphEdges: GraphEdgeRecord[];
  evidences: EvidenceRecord[];
  activeNodeId: string | null;
  selectedEdgeId: string | null;
  selectedEvidenceId: string | null;
  pendingConnectionSourceId: string | null;
  interactionMode: GraphInteractionMode;
  outlineLookup: Map<string, OutlineEntry>;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEvidence: (evidenceId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onSetPendingConnectionSource: (nodeId: string | null) => void;
  onCreateConnection: (sourceNodeId: string, targetNodeId: string, mode: GraphInteractionMode) => Promise<void>;
  onPersistNodePosition: (nodeId: string, position: GraphPoint) => Promise<void>;
  onPersistEvidencePosition: (evidenceId: string, position: GraphPoint) => Promise<void>;
  nodeDisplayOverrides?: Record<string, GraphNodeDisplay>;
  containerRef: RefObject<HTMLDivElement>;
  showEvidence: boolean;
}) {
  const [localPositions, setLocalPositions] = useState<Record<string, GraphPoint>>({});
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [panState, setPanState] = useState<PanState | null>(null);
  const [zoom, setZoom] = useState(1);
  const suppressClickNodeIdRef = useRef<string | null>(null);
  const suppressBackgroundClickRef = useRef(false);
  const previousCardSignatureRef = useRef<string>("");

  useEffect(() => {
    const validIds = new Set([
      ...tree.flatMap(function collect(node: TreeNode): string[] {
        return [node.id, ...node.children.flatMap(collect)];
      }),
      ...evidences.map((evidence) => evidence.id)
    ]);

    setLocalPositions((current) => {
      const nextEntries = Object.entries(current).filter(([nodeId]) => validIds.has(nodeId));
      if (nextEntries.length === Object.keys(current).length) {
        return current;
      }
      return Object.fromEntries(nextEntries);
    });
  }, [evidences, tree]);

  const scene = useMemo(
    () =>
      buildGraphScene({
        tree,
        outlineLookup,
        graphEdges,
        activeNodeId,
        selectedEdgeId,
        selectedEvidenceId,
        pendingConnectionSourceId,
        positionOverrides: localPositions,
        displayOverrides: nodeDisplayOverrides,
        evidences,
        showEvidence
      }),
    [
      tree,
      outlineLookup,
      graphEdges,
      activeNodeId,
      selectedEdgeId,
      selectedEvidenceId,
      pendingConnectionSourceId,
      localPositions,
      nodeDisplayOverrides,
      evidences,
      showEvidence
    ]
  );

  const cardSignature = useMemo(
    () => scene.cards.map((card) => `${card.id}:${card.width}:${card.height}:${card.shape}`).join("|"),
    [scene.cards]
  );

  const centerSceneAtZoom = (nextZoom: number) => {
    const viewport = containerRef.current;
    if (!viewport) {
      return;
    }

    const scaledWidth = Math.max(scene.width * nextZoom, viewport.clientWidth);
    const scaledHeight = Math.max(scene.height * nextZoom, viewport.clientHeight);
    viewport.scrollLeft = Math.max(0, (scaledWidth - viewport.clientWidth) / 2);
    viewport.scrollTop = Math.max(0, (scaledHeight - viewport.clientHeight) / 2);
  };

  const applyZoom = (nextZoom: number) => {
    const clampedZoom = clampValue(nextZoom, MIN_ZOOM, MAX_ZOOM);
    setZoom(clampedZoom);
    requestAnimationFrame(() => {
      centerSceneAtZoom(clampedZoom);
    });
  };

  const fitToScene = () => {
    const viewport = containerRef.current;
    if (!viewport || !scene.cards.length) {
      return;
    }

    const horizontalScale = (viewport.clientWidth - 64) / scene.width;
    const verticalScale = (viewport.clientHeight - 64) / scene.height;
    const nextZoom = clampValue(Math.min(horizontalScale, verticalScale), MIN_ZOOM, 1.15);
    setZoom(nextZoom);
    requestAnimationFrame(() => {
      centerSceneAtZoom(nextZoom);
    });
  };

  useEffect(() => {
    if (!scene.cards.length) {
      previousCardSignatureRef.current = "";
      return;
    }

    if (previousCardSignatureRef.current !== cardSignature) {
      previousCardSignatureRef.current = cardSignature;
      fitToScene();
    }
  }, [cardSignature, scene.cards.length]);

  useEffect(() => {
    if (!dragState || interactionMode !== "select") {
      return;
    }

    const handleMove = (event: MouseEvent) => {
      const deltaX = (event.clientX - dragState.startClientX) / zoom;
      const deltaY = (event.clientY - dragState.startClientY) / zoom;
      const nextPosition = {
        x: clampValue(dragState.startX + deltaX, scene.minX, 6000),
        y: clampValue(dragState.startY + deltaY, scene.minY, 6000)
      };

      setLocalPositions((current) => ({
        ...current,
        [dragState.cardId]: nextPosition
      }));

      if (!dragState.moved && (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3)) {
        setDragState((current) => (current ? { ...current, moved: true } : current));
      }
    };

    const handleUp = () => {
      const finalPosition = localPositions[dragState.cardId] ?? {
        x: dragState.startX,
        y: dragState.startY
      };

      if (dragState.moved) {
        suppressClickNodeIdRef.current = dragState.cardId;
        if (dragState.cardKind === "evidence") {
          void onPersistEvidencePosition(dragState.cardId, finalPosition);
        } else {
          void onPersistNodePosition(dragState.cardId, finalPosition);
        }
      }

      setDragState(null);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };

    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);

    return () => {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [dragState, interactionMode, localPositions, onPersistEvidencePosition, onPersistNodePosition, scene.minX, scene.minY, zoom]);

  useEffect(() => {
    if (!panState) {
      return;
    }

    const handleMove = (event: MouseEvent) => {
      const viewport = containerRef.current;
      if (!viewport) {
        return;
      }

      const deltaX = event.clientX - panState.startClientX;
      const deltaY = event.clientY - panState.startClientY;
      viewport.scrollLeft = panState.startScrollLeft - deltaX;
      viewport.scrollTop = panState.startScrollTop - deltaY;

      if (!panState.moved && (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3)) {
        setPanState((current) => (current ? { ...current, moved: true } : current));
      }
    };

    const handleUp = () => {
      if (panState.moved) {
        suppressBackgroundClickRef.current = true;
      }

      setPanState(null);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };

    document.body.style.userSelect = "none";
    document.body.style.cursor = "grab";
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);

    return () => {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [containerRef, panState]);

  if (!scene.cards.length) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-sm text-ink/55">
        Create a root node first and the graph will appear here as a visible tree with draggable nodes and semantic relations.
      </div>
    );
  }

  const width = Math.max(scene.width, 920);
  const height = Math.max(scene.height, 640);
  const viewportWidth = containerRef.current?.clientWidth ?? 920;
  const viewportHeight = containerRef.current?.clientHeight ?? 640;
  const scaledWidth = Math.max(width * zoom, viewportWidth, 920);
  const scaledHeight = Math.max(height * zoom, viewportHeight, 640);

  const handleCardClick = (card: GraphCard) => {
    if (suppressClickNodeIdRef.current === card.id) {
      suppressClickNodeIdRef.current = null;
      return;
    }

    if (card.kind === "evidence") {
      onSelectEvidence(card.id);
      onSelectEdge(null);
      onSetPendingConnectionSource(null);
      return;
    }

    onSelectEvidence(null);

    if (interactionMode === "select") {
      onSelectNode(card.id);
      onSelectEdge(null);
      return;
    }

    if (!pendingConnectionSourceId) {
      onSetPendingConnectionSource(card.id);
      onSelectNode(card.id);
      return;
    }

    if (pendingConnectionSourceId === card.id) {
      onSetPendingConnectionSource(null);
      return;
    }

    void onCreateConnection(pendingConnectionSourceId, card.id, interactionMode);
  };

  return (
    <div
      ref={containerRef}
      className="graph-canvas-grid h-full overflow-auto scrollbar-thin"
      onWheel={(event) => {
        if (!event.ctrlKey && !event.metaKey) {
          return;
        }

        event.preventDefault();
        applyZoom(event.deltaY < 0 ? zoom + ZOOM_STEP : zoom - ZOOM_STEP);
      }}
      onClick={() => {
        if (suppressBackgroundClickRef.current) {
          suppressBackgroundClickRef.current = false;
          return;
        }

        if (interactionMode === "select") {
          onSelectEdge(null);
          onSelectEvidence(null);
        }
        onSetPendingConnectionSource(null);
      }}
    >
      <div className="sticky left-0 top-0 z-20 flex justify-end p-3">
        <div className="flex items-center gap-2 rounded-full border border-white/80 bg-white/92 px-3 py-2 shadow-[0_12px_28px_rgba(16,20,24,0.12)] backdrop-blur">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              applyZoom(zoom - ZOOM_STEP);
            }}
            className="rounded-full border border-moss/20 px-2 py-1 text-sm text-pine hover:border-pine"
            aria-label="Zoom out"
          >
            -
          </button>
          <span className="min-w-[56px] text-center text-xs font-semibold tracking-[0.16em] text-ink/65">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              applyZoom(zoom + ZOOM_STEP);
            }}
            className="rounded-full border border-moss/20 px-2 py-1 text-sm text-pine hover:border-pine"
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              fitToScene();
            }}
            className="rounded-full border border-moss/20 px-3 py-1 text-xs font-medium text-pine hover:border-pine"
          >
            Fit
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              applyZoom(1);
            }}
            className="rounded-full border border-moss/20 px-3 py-1 text-xs font-medium text-pine hover:border-pine"
          >
            100%
          </button>
        </div>
      </div>

      <div className="relative min-h-full min-w-full" style={{ width: scaledWidth, height: scaledHeight }}>
        <div
          className="relative origin-top-left"
          style={{ width, height, transform: `scale(${zoom})` }}
          onMouseDown={(event) => {
            if (interactionMode !== "select") {
              return;
            }

            const isCanvasSurface = event.target === event.currentTarget || event.target instanceof SVGSVGElement;
            if (!isCanvasSurface) {
              return;
            }

            const viewport = containerRef.current;
            if (!viewport) {
              return;
            }

            event.preventDefault();
            setPanState({
              startClientX: event.clientX,
              startClientY: event.clientY,
              startScrollLeft: viewport.scrollLeft,
              startScrollTop: viewport.scrollTop,
              moved: false
            });
          }}
        >
          <svg className="absolute left-0 top-0" width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none">
            <defs>
              <marker id="tree-edge-arrow" markerWidth="12" markerHeight="12" refX="9" refY="6" orient="auto">
                <path d="M 0 0 L 12 6 L 0 12 z" fill="#26413c" />
              </marker>
              <marker id="graph-edge-arrow" markerWidth="12" markerHeight="12" refX="9" refY="6" orient="auto">
                <path d="M 0 0 L 12 6 L 0 12 z" fill="#8c6744" />
              </marker>
              <marker id="graph-edge-arrow-active" markerWidth="12" markerHeight="12" refX="9" refY="6" orient="auto">
                <path d="M 0 0 L 12 6 L 0 12 z" fill="#26413c" />
              </marker>
              <marker id="evidence-edge-arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#5f7a70" />
              </marker>
              <marker id="evidence-edge-arrow-active" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#26413c" />
              </marker>
            </defs>

            {scene.edges.map((edge) => {
              const labelText = edge.label ?? (edge.variant === "tree" ? null : edge.relationType);
              const stroke =
                edge.variant === "tree"
                  ? edge.active
                    ? "#26413c"
                    : "rgba(38, 65, 60, 0.36)"
                  : edge.variant === "graph"
                    ? edge.active
                      ? "#26413c"
                      : "rgba(140, 103, 68, 0.78)"
                    : edge.active
                      ? "#26413c"
                      : "rgba(95, 122, 112, 0.68)";
              const markerId =
                edge.variant === "tree"
                  ? "tree-edge-arrow"
                  : edge.variant === "graph"
                    ? edge.active
                      ? "graph-edge-arrow-active"
                      : "graph-edge-arrow"
                    : edge.active
                      ? "evidence-edge-arrow-active"
                      : "evidence-edge-arrow";

              return (
                <g key={edge.id}>
                  <path
                    d={edge.d}
                    stroke={stroke}
                    strokeWidth={edge.variant === "tree" ? 2.4 : edge.variant === "graph" ? (edge.active ? 3 : 2.5) : edge.active ? 2.6 : 2.1}
                    strokeDasharray={edge.variant === "graph" ? "10 8" : edge.variant === "evidence" ? "4 6" : undefined}
                    markerStart={edge.variant === "graph" && edge.direction === "bidirectional" ? `url(#${markerId})` : undefined}
                    markerEnd={`url(#${markerId})`}
                    fill="none"
                    className={edge.selectable ? "cursor-pointer" : "pointer-events-none"}
                    onClick={(event) => {
                      if (!edge.selectable) {
                        return;
                      }
                      event.stopPropagation();
                      onSelectEdge(edge.id);
                      onSelectEvidence(null);
                      onSelectNode(null);
                      onSetPendingConnectionSource(null);
                    }}
                  />

                  {labelText ? (
                    <g className="pointer-events-none">
                      <rect
                        x={edge.midpoint.x - Math.max(36, labelText.length * 3.4)}
                        y={edge.midpoint.y - 11}
                        width={Math.max(72, labelText.length * 6.8)}
                        height={22}
                        rx={11}
                        fill="rgba(255,255,255,0.94)"
                        stroke={stroke}
                        strokeWidth={1}
                      />
                      <text
                        x={edge.midpoint.x}
                        y={edge.midpoint.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="10"
                        fontWeight="600"
                        fill={stroke}
                      >
                        {labelText}
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}
          </svg>

          {scene.cards.map((card) => {
            const EvidenceIcon = getEvidenceIcon(card.evidenceKind);

            return (
              <button
                key={card.id}
                type="button"
                data-node-id={card.kind === "node" ? card.id : undefined}
                data-evidence-id={card.kind === "evidence" ? card.id : undefined}
                onClick={(event) => {
                  event.stopPropagation();
                  handleCardClick(card);
                }}
                onMouseDown={(event) => {
                  if (event.button !== 0 || interactionMode !== "select" || !card.draggable) {
                    return;
                  }

                  event.stopPropagation();
                  setDragState({
                    cardId: card.id,
                    cardKind: card.kind,
                    startClientX: event.clientX,
                    startClientY: event.clientY,
                    startX: card.x,
                    startY: card.y,
                    moved: false
                  });
                }}
                className={clsx(
                  "absolute border px-4 py-4 text-left transition duration-150",
                  card.draggable && interactionMode === "select" ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
                  card.kind === "node"
                    ? card.active
                      ? "border-pine bg-[#eef4ef] shadow-[0_18px_40px_rgba(38,65,60,0.18)]"
                      : card.pending
                        ? "border-[#8c6744] bg-[#fff6ec] shadow-[0_16px_38px_rgba(140,103,68,0.18)]"
                        : "border-moss/20 bg-white shadow-[0_10px_28px_rgba(16,20,24,0.12)] hover:border-moss/40 hover:shadow-[0_14px_34px_rgba(16,20,24,0.16)]"
                    : card.active
                      ? "border-[#8c6744] bg-[#fff5e6] shadow-[0_18px_40px_rgba(140,103,68,0.20)]"
                      : "border-[#d8bf9e] bg-[#fffaf1] shadow-[0_10px_28px_rgba(140,103,68,0.12)] hover:border-[#8c6744]/60 hover:shadow-[0_14px_34px_rgba(140,103,68,0.18)]"
                )}
                style={{
                  left: card.x,
                  top: card.y,
                  width: card.width,
                  height: card.height,
                  borderRadius: card.shape === "pill" ? 999 : card.shape === "square" ? 12 : 24
                }}
              >
                {card.kind === "node" ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold tracking-[0.16em] text-white">
                        {card.path}
                      </span>
                      <span className="text-[11px] uppercase tracking-[0.16em] text-ink/45">L{card.depth + 1}</span>
                    </div>
                    <div className="mt-4 text-sm font-semibold leading-5 text-ink">{card.title}</div>
                    <div className="mt-3 text-xs text-ink/55">
                      {card.childrenCount} children - {card.blockCount} block{card.blockCount === 1 ? "" : "s"}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#8c6744] px-2.5 py-1 text-[11px] font-semibold tracking-[0.14em] text-white">
                        <EvidenceIcon size={12} />
                        Evidence
                      </span>
                      <span className="text-[11px] uppercase tracking-[0.16em] text-ink/45">{formatEvidenceKind(card.evidenceKind)}</span>
                    </div>
                    <div className="mt-3 text-sm font-semibold leading-5 text-ink">{card.title}</div>
                    <div className="mt-2 text-xs leading-5 text-ink/55">
                      {card.linkedNodeCount} linked node{card.linkedNodeCount === 1 ? "" : "s"} - {getEvidenceMeta(card)}
                    </div>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
