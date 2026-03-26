import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import clsx from "clsx";
import type { GraphEdgeRecord, TreeNode } from "@/lib/types";
import type { GraphInteractionMode, GraphNodeDisplay, GraphPoint, OutlineEntry } from "./utils";
import { buildGraphScene, clampValue } from "./utils";

type DragState = {
  nodeId: string;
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

export function GraphCanvas({
  tree,
  graphEdges,
  activeNodeId,
  selectedEdgeId,
  pendingConnectionSourceId,
  interactionMode,
  outlineLookup,
  onSelectNode,
  onSelectEdge,
  onSetPendingConnectionSource,
  onCreateConnection,
  onPersistNodePosition,
  nodeDisplayOverrides,
  containerRef
}: {
  tree: TreeNode[];
  graphEdges: GraphEdgeRecord[];
  activeNodeId: string | null;
  selectedEdgeId: string | null;
  pendingConnectionSourceId: string | null;
  interactionMode: GraphInteractionMode;
  outlineLookup: Map<string, OutlineEntry>;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onSetPendingConnectionSource: (nodeId: string | null) => void;
  onCreateConnection: (sourceNodeId: string, targetNodeId: string, mode: GraphInteractionMode) => Promise<void>;
  onPersistNodePosition: (nodeId: string, position: GraphPoint) => Promise<void>;
  nodeDisplayOverrides?: Record<string, GraphNodeDisplay>;
  containerRef: RefObject<HTMLDivElement>;
}) {
  const [localPositions, setLocalPositions] = useState<Record<string, GraphPoint>>({});
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [panState, setPanState] = useState<PanState | null>(null);
  const [zoom, setZoom] = useState(1);
  const suppressClickNodeIdRef = useRef<string | null>(null);
  const suppressBackgroundClickRef = useRef(false);
  const previousCardSignatureRef = useRef<string>("");

  useEffect(() => {
    const validIds = new Set(
      tree.flatMap(function collect(node: TreeNode): string[] {
        return [node.id, ...node.children.flatMap(collect)];
      })
    );

    setLocalPositions((current) => {
      const nextEntries = Object.entries(current).filter(([nodeId]) => validIds.has(nodeId));
      if (nextEntries.length === Object.keys(current).length) {
        return current;
      }
      return Object.fromEntries(nextEntries);
    });
  }, [tree]);

  const scene = useMemo(
    () =>
      buildGraphScene({
        tree,
        outlineLookup,
        graphEdges,
        activeNodeId,
        selectedEdgeId,
        pendingConnectionSourceId,
        positionOverrides: localPositions,
        displayOverrides: nodeDisplayOverrides
      }),
    [
      tree,
      outlineLookup,
      graphEdges,
      activeNodeId,
      selectedEdgeId,
      pendingConnectionSourceId,
      localPositions,
      nodeDisplayOverrides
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
        [dragState.nodeId]: nextPosition
      }));

      if (!dragState.moved && (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3)) {
        setDragState((current) => (current ? { ...current, moved: true } : current));
      }
    };

    const handleUp = () => {
      const finalPosition = localPositions[dragState.nodeId] ?? {
        x: dragState.startX,
        y: dragState.startY
      };

      if (dragState.moved) {
        suppressClickNodeIdRef.current = dragState.nodeId;
        void onPersistNodePosition(dragState.nodeId, finalPosition);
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
  }, [dragState, interactionMode, localPositions, onPersistNodePosition, scene.minX, scene.minY, zoom]);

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

  const handleNodeClick = (nodeId: string) => {
    if (suppressClickNodeIdRef.current === nodeId) {
      suppressClickNodeIdRef.current = null;
      return;
    }

    if (interactionMode === "select") {
      onSelectNode(nodeId);
      onSelectEdge(null);
      return;
    }

    if (!pendingConnectionSourceId) {
      onSetPendingConnectionSource(nodeId);
      onSelectNode(nodeId);
      return;
    }

    if (pendingConnectionSourceId === nodeId) {
      onSetPendingConnectionSource(null);
      return;
    }

    void onCreateConnection(pendingConnectionSourceId, nodeId, interactionMode);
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
            </defs>

            {scene.edges.map((edge) => {
              const labelText = edge.label ?? (edge.variant === "graph" ? edge.relationType : null);
              const stroke =
                edge.variant === "tree"
                  ? edge.active
                    ? "#26413c"
                    : "rgba(38, 65, 60, 0.36)"
                  : edge.active
                    ? "#26413c"
                    : "rgba(140, 103, 68, 0.78)";
              const markerId =
                edge.variant === "tree"
                  ? "tree-edge-arrow"
                  : edge.active
                    ? "graph-edge-arrow-active"
                    : "graph-edge-arrow";

              return (
                <g key={edge.id}>
                  <path
                    d={edge.d}
                    stroke={stroke}
                    strokeWidth={edge.variant === "tree" ? 2.4 : edge.active ? 3 : 2.5}
                    strokeDasharray={edge.variant === "graph" ? "10 8" : undefined}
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

          {scene.cards.map((card) => (
            <button
              key={card.id}
              type="button"
              data-node-id={card.id}
              onClick={(event) => {
                event.stopPropagation();
                handleNodeClick(card.id);
              }}
              onMouseDown={(event) => {
                if (event.button !== 0 || interactionMode !== "select") {
                  return;
                }

                event.stopPropagation();
                setDragState({
                  nodeId: card.id,
                  startClientX: event.clientX,
                  startClientY: event.clientY,
                  startX: card.x,
                  startY: card.y,
                  moved: false
                });
              }}
              className={clsx(
                "absolute border px-4 py-4 text-left transition duration-150",
                interactionMode === "select" ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
                card.active
                  ? "border-pine bg-[#eef4ef] shadow-[0_18px_40px_rgba(38,65,60,0.18)]"
                  : card.pending
                    ? "border-[#8c6744] bg-[#fff6ec] shadow-[0_16px_38px_rgba(140,103,68,0.18)]"
                    : "border-moss/20 bg-white shadow-[0_10px_28px_rgba(16,20,24,0.12)] hover:border-moss/40 hover:shadow-[0_14px_34px_rgba(16,20,24,0.16)]"
              )}
              style={{
                left: card.x,
                top: card.y,
                width: card.width,
                height: card.height,
                borderRadius: card.shape === "pill" ? 999 : card.shape === "square" ? 12 : 24
              }}
            >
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
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
