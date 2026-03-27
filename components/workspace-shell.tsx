"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent as ReactMouseEvent
} from "react";
import clsx from "clsx";
import {
  ArrowLeftRight,
  ArrowRight,
  Download,
  FolderPlus,
  GitBranchPlus,
  Loader2,
  MousePointer2,
  MoveUpRight,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Unlink2,
  Upload
} from "lucide-react";
import { useThinkTreeStore } from "@/store/use-thinktree-store";
import type {
  ChatProviderKey,
  GraphNodeShape,
  MessageRecord,
  ProjectSummary,
  ProjectTreeResponse,
  SessionArtifactRecord,
  SessionDetail,
  SessionScopeMode,
  SessionSummary
} from "@/lib/types";
import { findNodeById } from "@/lib/utils";
import { BlockEditorCard } from "./workspace/block-editor-card";
import { ChatPanel } from "./workspace/chat-panel";
import { GraphCanvas } from "./workspace/graph-canvas";
import { OutlineTree } from "./workspace/outline-tree";
import { ResizeHandle } from "./workspace/resize-handle";
import {
  buildOutlineEntries,
  clampValue,
  findAncestorIds,
  getNodeDisplaySettings,
  normalizeGraphShape,
  parseJson,
  serializeGraphEdges,
  serializeTree,
  slugify,
  type GraphInteractionMode,
  type GraphPoint,
  type ProjectExport
} from "./workspace/utils";

type RightPanelMode = "editor" | "chat";

export function WorkspaceShell() {
  const {
    projects,
    activeProjectId,
    activeNodeId,
    activeTree,
    isLoading,
    error,
    setProjects,
    setActiveProjectId,
    setActiveNodeId,
    setActiveTree,
    setLoading,
    setError
  } = useThinkTreeStore();

  const [leftPanelWidth, setLeftPanelWidth] = useState(320);
  const [graphPanelWidth, setGraphPanelWidth] = useState(760);
  const [sourceRatio, setSourceRatio] = useState(0.52);
  const [collapsedNodeIds, setCollapsedNodeIds] = useState<Set<string>>(() => new Set());
  const [graphMode, setGraphMode] = useState<GraphInteractionMode>("select");
  const [pendingConnectionSourceId, setPendingConnectionSourceId] = useState<string | null>(null);
  const [selectedGraphEdgeId, setSelectedGraphEdgeId] = useState<string | null>(null);
  const [nodeWidthDraft, setNodeWidthDraft] = useState(248);
  const [nodeHeightDraft, setNodeHeightDraft] = useState(116);
  const [nodeShapeDraft, setNodeShapeDraft] = useState<GraphNodeShape>("rounded");
  const [rightPanelMode, setRightPanelMode] = useState<RightPanelMode>("editor");
  const [sessionSummaries, setSessionSummaries] = useState<SessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<SessionDetail | null>(null);
  const [chatProviderDraft, setChatProviderDraft] = useState<ChatProviderKey>("mock");
  const [chatScopeDraft, setChatScopeDraft] = useState<SessionScopeMode>("node+graph");
  const [chatDraft, setChatDraft] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);
  const [isChatBusy, setIsChatBusy] = useState(false);
  const [artifactBusyId, setArtifactBusyId] = useState<string | null>(null);

  const graphContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const outlineEntries = useMemo(() => buildOutlineEntries(activeTree?.tree ?? []), [activeTree]);
  const outlineLookup = useMemo(
    () => new Map(outlineEntries.map((entry) => [entry.node.id, entry])),
    [outlineEntries]
  );

  const activeNode = useMemo(
    () => (activeNodeId && activeTree ? findNodeById(activeTree.tree, activeNodeId) : null),
    [activeNodeId, activeTree]
  );
  const activeNodeDisplay = useMemo(
    () => (activeNode ? getNodeDisplaySettings(activeNode) : null),
    [activeNode]
  );

  const selectedGraphEdge =
    activeTree?.graphEdges.find((edge) => edge.id === selectedGraphEdgeId) ?? null;
  const currentProject = projects.find((project) => project.id === activeProjectId) ?? null;
  const isNodeDisplayDirty =
    !!activeNodeDisplay &&
    (Math.round(nodeWidthDraft) !== activeNodeDisplay.width ||
      Math.round(nodeHeightDraft) !== activeNodeDisplay.height ||
      nodeShapeDraft !== activeNodeDisplay.shape);
  const liveNodeDisplayOverrides = useMemo(
    () =>
      activeNode
        ? {
            [activeNode.id]: {
              width: Math.round(nodeWidthDraft),
              height: Math.round(nodeHeightDraft),
              shape: normalizeGraphShape(nodeShapeDraft)
            }
          }
        : undefined,
    [activeNode, nodeWidthDraft, nodeHeightDraft, nodeShapeDraft]
  );
  const activeNodePath = activeNode ? outlineLookup.get(activeNode.id)?.path ?? null : null;

  const handleSelectNode = useCallback(
    (nodeId: string | null) => {
      setActiveNodeId(nodeId);
      if (nodeId) {
        setSelectedGraphEdgeId(null);
      }
    },
    [setActiveNodeId]
  );

  const beginHorizontalResize = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>, onMove: (clientX: number) => void) => {
      event.preventDefault();

      const handleMove = (moveEvent: MouseEvent) => {
        onMove(moveEvent.clientX);
      };

      const handleUp = () => {
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        document.removeEventListener("mousemove", handleMove);
        document.removeEventListener("mouseup", handleUp);
      };

      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", handleMove);
      document.addEventListener("mouseup", handleUp);
    },
    []
  );

  const startProjectsResize = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const startX = event.clientX;
      const initial = leftPanelWidth;
      beginHorizontalResize(event, (clientX) => {
        setLeftPanelWidth(clampValue(initial + clientX - startX, 270, 460));
      });
    },
    [beginHorizontalResize, leftPanelWidth]
  );

  const startGraphResize = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const startX = event.clientX;
      const initial = graphPanelWidth;
      beginHorizontalResize(event, (clientX) => {
        const maxWidth = Math.max(620, window.innerWidth - leftPanelWidth - 360);
        setGraphPanelWidth(clampValue(initial + clientX - startX, 560, maxWidth));
      });
    },
    [beginHorizontalResize, graphPanelWidth, leftPanelWidth]
  );

  const startSourceResize = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const container = event.currentTarget.parentElement;
      if (!container) {
        return;
      }

      const rect = container.getBoundingClientRect();
      beginHorizontalResize(event, (clientX) => {
        const nextRatio = clampValue((clientX - rect.left) / rect.width, 0.34, 0.66);
        setSourceRatio(nextRatio);
      });
    },
    [beginHorizontalResize]
  );

  const executeRequest = useCallback(
    async function executeRequest<T>(task: () => Promise<T>, fallbackMessage: string): Promise<T | null> {
      setError(null);
      try {
        return await task();
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : fallbackMessage);
        return null;
      }
    },
    [setError]
  );

  const fetchProjects = useCallback(
    async (preferredProjectId?: string | null) => {
      setLoading(true);
      setError(null);

      try {
        const projectList = await parseJson<ProjectSummary[]>(await fetch("/api/projects", { cache: "no-store" }));
        setProjects(projectList);

        const nextProjectId =
          preferredProjectId && projectList.some((project) => project.id === preferredProjectId)
            ? preferredProjectId
            : activeProjectId && projectList.some((project) => project.id === activeProjectId)
              ? activeProjectId
              : projectList[0]?.id ?? null;

        setActiveProjectId(nextProjectId);
        if (!nextProjectId) {
          setActiveTree(null);
          setActiveNodeId(null);
        }
      } catch (fetchError) {
        setError(fetchError instanceof Error ? fetchError.message : "Failed to load projects");
      } finally {
        setLoading(false);
      }
    },
    [activeProjectId, setActiveNodeId, setActiveProjectId, setActiveTree, setError, setLoading, setProjects]
  );

  const fetchTree = useCallback(
    async (projectId: string, preferredNodeId?: string | null) => {
      setLoading(true);
      setError(null);

      try {
        const treeResponse = await parseJson<ProjectTreeResponse>(
          await fetch(`/api/projects/${projectId}/tree`, { cache: "no-store" })
        );
        setActiveTree(treeResponse);

        const nextNodeId =
          preferredNodeId && findNodeById(treeResponse.tree, preferredNodeId)
            ? preferredNodeId
            : activeNodeId && findNodeById(treeResponse.tree, activeNodeId)
              ? activeNodeId
              : treeResponse.tree[0]?.id ?? null;

        setActiveNodeId(nextNodeId);
      } catch (fetchError) {
        setError(fetchError instanceof Error ? fetchError.message : "Failed to load tree");
      } finally {
        setLoading(false);
      }
    },
    [activeNodeId, setActiveNodeId, setActiveTree, setError, setLoading]
  );

  const loadSessionSummaries = useCallback(
    async (preferredSessionId?: string | null) => {
      if (!activeProjectId || !activeNodeId) {
        setSessionSummaries([]);
        setActiveSessionId(null);
        setActiveSession(null);
        return null;
      }

      const sessions = await parseJson<SessionSummary[]>(
        await fetch(
          `/api/sessions?projectId=${encodeURIComponent(activeProjectId)}&nodeId=${encodeURIComponent(activeNodeId)}`,
          { cache: "no-store" }
        )
      );

      setSessionSummaries(sessions);

      const nextSessionId =
        preferredSessionId && sessions.some((session) => session.id === preferredSessionId)
          ? preferredSessionId
          : activeSessionId && sessions.some((session) => session.id === activeSessionId)
            ? activeSessionId
            : sessions[0]?.id ?? null;

      setActiveSessionId(nextSessionId);
      if (!nextSessionId) {
        setActiveSession(null);
      }

      return nextSessionId;
    },
    [activeNodeId, activeProjectId, activeSessionId]
  );

  const loadSessionDetail = useCallback(async (sessionId: string) => {
    const detail = await parseJson<SessionDetail>(await fetch(`/api/sessions/${sessionId}`, { cache: "no-store" }));
    setActiveSession(detail);
    setChatProviderDraft(detail.providerKey);
    setChatScopeDraft(detail.scopeMode);
    return detail;
  }, []);

  useEffect(() => {
    void fetchProjects();
  }, [fetchProjects]);

  useEffect(() => {
    if (activeProjectId) {
      void fetchTree(activeProjectId);
    }
  }, [activeProjectId, fetchTree]);

  useEffect(() => {
    setCollapsedNodeIds(new Set());
    setPendingConnectionSourceId(null);
    setSelectedGraphEdgeId(null);
    setGraphMode("select");
  }, [activeProjectId]);

  useEffect(() => {
    if (!activeNodeId || !activeTree) {
      return;
    }

    const ancestors = findAncestorIds(activeTree.tree, activeNodeId);
    if (!ancestors) {
      return;
    }

    setCollapsedNodeIds((current) => {
      const next = new Set(current);
      let changed = false;
      for (const ancestorId of ancestors) {
        if (next.delete(ancestorId)) {
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [activeNodeId, activeTree]);

  useEffect(() => {
    if (!activeNodeId || !graphContainerRef.current) {
      return;
    }

    const activeElement = graphContainerRef.current.querySelector(`[data-node-id="${activeNodeId}"]`);
    if (activeElement instanceof HTMLElement) {
      activeElement.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }
  }, [activeNodeId, activeProjectId]);

  useEffect(() => {
    if (!activeNode) {
      return;
    }

    const display = getNodeDisplaySettings(activeNode);
    setNodeWidthDraft(display.width);
    setNodeHeightDraft(display.height);
    setNodeShapeDraft(display.shape);
  }, [activeNode]);

  useEffect(() => {
    if (!activeProjectId || !activeNodeId) {
      setSessionSummaries([]);
      setActiveSessionId(null);
      setActiveSession(null);
      setChatDraft("");
      setChatError(null);
      return;
    }

    let ignore = false;
    setIsChatBusy(true);
    setChatError(null);

    void (async () => {
      try {
        await loadSessionSummaries();
      } catch (fetchError) {
        if (!ignore) {
          setChatError(fetchError instanceof Error ? fetchError.message : "Failed to load chat sessions");
          setSessionSummaries([]);
          setActiveSessionId(null);
          setActiveSession(null);
        }
      } finally {
        if (!ignore) {
          setIsChatBusy(false);
        }
      }
    })();

    return () => {
      ignore = true;
    };
  }, [activeNodeId, activeProjectId, loadSessionSummaries]);

  useEffect(() => {
    if (!activeSessionId) {
      setActiveSession(null);
      return;
    }

    let ignore = false;
    setIsChatBusy(true);
    setChatError(null);

    void (async () => {
      try {
        await loadSessionDetail(activeSessionId);
      } catch (fetchError) {
        if (!ignore) {
          setChatError(fetchError instanceof Error ? fetchError.message : "Failed to load the selected chat");
        }
      } finally {
        if (!ignore) {
          setIsChatBusy(false);
        }
      }
    })();

    return () => {
      ignore = true;
    };
  }, [activeSessionId, loadSessionDetail]);

  const createProject = async () => {
    const title = window.prompt("Project title", `Research Project ${projects.length + 1}`);
    if (title === null) {
      return;
    }

    const project = await executeRequest(
      async () =>
        parseJson<{ id: string }>(
          await fetch("/api/projects", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title })
          })
        ),
      "Failed to create project"
    );

    if (project) {
      await fetchProjects(project.id);
    }
  };

  const renameProject = async (project: ProjectSummary) => {
    const title = window.prompt("Rename project", project.title);
    if (!title || title === project.title) {
      return;
    }

    const result = await executeRequest(
      async () =>
        parseJson(
          await fetch(`/api/projects/${project.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title })
          })
        ),
      "Failed to rename project"
    );

    if (result) {
      await fetchProjects(project.id);
    }
  };

  const deleteProject = async (project: ProjectSummary) => {
    if (!window.confirm(`Delete project "${project.title}"? This removes the full tree and graph.`)) {
      return;
    }

    const result = await executeRequest(
      async () => parseJson(await fetch(`/api/projects/${project.id}`, { method: "DELETE" })),
      "Failed to delete project"
    );

    if (result) {
      await fetchProjects(project.id === activeProjectId ? null : activeProjectId);
    }
  };

  const createNode = async (parentId: string | null) => {
    if (!activeProjectId) {
      return;
    }

    const title = window.prompt("Node title", "New Node");
    if (title === null) {
      return;
    }

    const node = await executeRequest(
      async () =>
        parseJson<{ id: string }>(
          await fetch("/api/nodes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ projectId: activeProjectId, parentId, title })
          })
        ),
      "Failed to create node"
    );

    if (node) {
      await fetchTree(activeProjectId, node.id);
    }
  };

  const renameNode = async () => {
    if (!activeNode || !activeProjectId) {
      return;
    }

    const title = window.prompt("Rename node", activeNode.title);
    if (!title || title === activeNode.title) {
      return;
    }

    const result = await executeRequest(
      async () =>
        parseJson(
          await fetch(`/api/nodes/${activeNode.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title })
          })
        ),
      "Failed to rename node"
    );

    if (result) {
      await fetchTree(activeProjectId, activeNode.id);
    }
  };

  const moveSelectedNodeToRoot = async () => {
    if (!activeNode || !activeProjectId) {
      return;
    }

    const result = await executeRequest(
      async () =>
        parseJson(
          await fetch(`/api/nodes/${activeNode.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ parentId: null })
          })
        ),
      "Failed to move node to root"
    );

    if (result) {
      await fetchTree(activeProjectId, activeNode.id);
    }
  };

  const deleteNode = async () => {
    if (!activeNode || !activeProjectId) {
      return;
    }

    if (!window.confirm(`Delete "${activeNode.title}" and all descendants?`)) {
      return;
    }

    const result = await executeRequest(
      async () => parseJson(await fetch(`/api/nodes/${activeNode.id}`, { method: "DELETE" })),
      "Failed to delete node"
    );

    if (result) {
      await fetchTree(activeProjectId);
    }
  };

  const updateBlock = async (blockId: string, original: string, content: string) => {
    if (content === original || !activeProjectId) {
      return;
    }

    const result = await executeRequest(
      async () =>
        parseJson(
          await fetch(`/api/blocks/${blockId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content })
          })
        ),
      "Failed to update block"
    );

    if (result) {
      await fetchTree(activeProjectId, activeNodeId);
    }
  };

  const addBlock = async () => {
    if (!activeNode || !activeProjectId) {
      return;
    }

    const result = await executeRequest(
      async () =>
        parseJson(
          await fetch("/api/blocks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nodeId: activeNode.id, content: "" })
          })
        ),
      "Failed to add block"
    );

    if (result) {
      await fetchTree(activeProjectId, activeNode.id);
    }
  };

  const removeBlock = async (blockId: string) => {
    if (!activeProjectId) {
      return;
    }

    const result = await executeRequest(
      async () => parseJson(await fetch(`/api/blocks/${blockId}`, { method: "DELETE" })),
      "Failed to delete block"
    );

    if (result) {
      await fetchTree(activeProjectId, activeNodeId);
    }
  };

  const persistNodePosition = async (nodeId: string, position: GraphPoint) => {
    if (!activeProjectId) {
      return;
    }

    const result = await executeRequest(
      async () =>
        parseJson(
          await fetch(`/api/nodes/${nodeId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ x: position.x, y: position.y })
          })
        ),
      "Failed to save node position"
    );

    if (result) {
      await fetchTree(activeProjectId, nodeId);
    }
  };

  const persistNodeDisplay = async () => {
    if (!activeNode || !activeProjectId || !isNodeDisplayDirty) {
      return;
    }

    const result = await executeRequest(
      async () =>
        parseJson(
          await fetch(`/api/nodes/${activeNode.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              graphWidth: Math.round(nodeWidthDraft),
              graphHeight: Math.round(nodeHeightDraft),
              graphShape: normalizeGraphShape(nodeShapeDraft)
            })
          })
        ),
      "Failed to save node display settings"
    );

    if (result) {
      await fetchTree(activeProjectId, activeNode.id);
    }
  };

  const createConnection = async (
    sourceNodeId: string,
    targetNodeId: string,
    mode: GraphInteractionMode
  ) => {
    if (!activeProjectId || sourceNodeId === targetNodeId) {
      setPendingConnectionSourceId(null);
      return;
    }

    if (mode === "connect-hierarchy") {
      const result = await executeRequest(
        async () =>
          parseJson(
            await fetch(`/api/nodes/${targetNodeId}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ parentId: sourceNodeId })
            })
          ),
        "Failed to create parent-child relation"
      );

      if (result) {
        setPendingConnectionSourceId(null);
        handleSelectNode(targetNodeId);
        await fetchTree(activeProjectId, targetNodeId);
      }

      return;
    }

    const relation = await executeRequest(
      async () =>
        parseJson<{ id: string }>(
          await fetch("/api/graph-edges", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectId: activeProjectId,
              sourceNodeId,
              targetNodeId,
              relationType: "related",
              direction: "bidirectional"
            })
          })
        ),
      "Failed to create semantic relation"
    );

    if (relation) {
      setPendingConnectionSourceId(null);
      setSelectedGraphEdgeId(relation.id);
      await fetchTree(activeProjectId, activeNodeId ?? sourceNodeId);
    }
  };

  const deleteSelectedGraphEdge = async () => {
    if (!selectedGraphEdgeId || !activeProjectId) {
      return;
    }

    const result = await executeRequest(
      async () => parseJson(await fetch(`/api/graph-edges/${selectedGraphEdgeId}`, { method: "DELETE" })),
      "Failed to delete graph relation"
    );

    if (result) {
      setSelectedGraphEdgeId(null);
      await fetchTree(activeProjectId, activeNodeId);
    }
  };

  const toggleCollapse = useCallback((nodeId: string) => {
    setCollapsedNodeIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  const exportCurrentProject = () => {
    if (!activeTree) {
      setError("Select a project before exporting.");
      return;
    }

    const payload: ProjectExport = {
      version: 3,
      title: activeTree.title,
      exportedAt: new Date().toISOString(),
      tree: serializeTree(activeTree.tree),
      graphEdges: serializeGraphEdges(activeTree.graphEdges)
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${slugify(activeTree.title)}.thinktree.json`;
    anchor.click();
    window.URL.revokeObjectURL(url);
  };

  const importCurrentProject = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    const importedProject = await executeRequest(
      async () => {
        const raw = await file.text();
        const parsed = JSON.parse(raw) as Partial<ProjectExport>;

        if (!parsed || !Array.isArray(parsed.tree)) {
          throw new Error("Invalid ThinkTree project file.");
        }

        const fallbackTitle = file.name.replace(/\.[^.]+$/, "") || "Imported Project";

        return parseJson<{ id: string }>(
          await fetch("/api/projects/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title : fallbackTitle,
              tree: parsed.tree,
              graphEdges: Array.isArray(parsed.graphEdges) ? parsed.graphEdges : []
            })
          })
        );
      },
      "Failed to import project"
    );

    if (importedProject) {
      await fetchProjects(importedProject.id);
    }
  };

  const createSession = async () => {
    if (!activeProjectId || !activeNodeId) {
      return null;
    }

    setRightPanelMode("chat");
    setIsChatBusy(true);
    setChatError(null);

    try {
      const session = await parseJson<SessionSummary>(
        await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: activeProjectId,
            primaryNodeId: activeNodeId,
            providerKey: chatProviderDraft,
            scopeMode: chatScopeDraft
          })
        })
      );

      await loadSessionSummaries(session.id);
      await loadSessionDetail(session.id);
      return session.id;
    } catch (requestError) {
      setChatError(requestError instanceof Error ? requestError.message : "Failed to create chat session");
      return null;
    } finally {
      setIsChatBusy(false);
    }
  };

  const sendChatMessage = async () => {
    const content = chatDraft.trim();
    if (!content) {
      return;
    }

    setRightPanelMode("chat");
    const sessionId = activeSessionId ?? (await createSession());
    if (!sessionId) {
      return;
    }

    setIsChatBusy(true);
    setChatError(null);

    try {
      const detail = await parseJson<SessionDetail>(
        await fetch(`/api/sessions/${sessionId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content,
            providerKey: chatProviderDraft,
            scopeMode: chatScopeDraft
          })
        })
      );

      setChatDraft("");
      setActiveSession(detail);
      setActiveSessionId(detail.id);
      await loadSessionSummaries(detail.id);
    } catch (requestError) {
      setChatError(requestError instanceof Error ? requestError.message : "Failed to send message");
    } finally {
      setIsChatBusy(false);
    }
  };

  const createArtifactFromMessage = async (message: MessageRecord, selectedText: string | null) => {
    if (!activeSessionId) {
      return;
    }

    const content = selectedText?.trim() || message.content.trim();
    const suggestedTitle =
      content
        .split(/\n+/)
        .map((line) => line.replace(/^#+\s*/, "").trim())
        .find(Boolean)
        ?.slice(0, 72) || "New Artifact";
    const title = window.prompt("Artifact title", suggestedTitle);
    if (title === null) {
      return;
    }

    setIsChatBusy(true);
    setChatError(null);

    try {
      await parseJson(
        await fetch(`/api/sessions/${activeSessionId}/artifacts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            content,
            sourceMessageId: message.id
          })
        })
      );

      await loadSessionDetail(activeSessionId);
      await loadSessionSummaries(activeSessionId);
    } catch (requestError) {
      setChatError(requestError instanceof Error ? requestError.message : "Failed to create artifact");
    } finally {
      setIsChatBusy(false);
    }
  };

  const promoteArtifactToBlock = async (artifact: SessionArtifactRecord) => {
    if (!activeNode || !activeProjectId || !activeSessionId) {
      return;
    }

    setArtifactBusyId(artifact.id);
    setChatError(null);

    try {
      await parseJson(
        await fetch("/api/blocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nodeId: activeNode.id,
            content: artifact.content
          })
        })
      );

      await parseJson(
        await fetch(`/api/session-artifacts/${artifact.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "promoted" })
        })
      );

      await fetchTree(activeProjectId, activeNode.id);
      await loadSessionDetail(activeSessionId);
      await loadSessionSummaries(activeSessionId);
    } catch (requestError) {
      setChatError(requestError instanceof Error ? requestError.message : "Failed to promote artifact to block");
    } finally {
      setArtifactBusyId(null);
    }
  };

  const promoteArtifactToChildNode = async (artifact: SessionArtifactRecord) => {
    if (!activeNode || !activeProjectId || !activeSessionId) {
      return;
    }

    setArtifactBusyId(artifact.id);
    setChatError(null);

    try {
      const newNode = await parseJson<{ id: string; blocks: Array<{ id: string }> }>(
        await fetch("/api/nodes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: activeProjectId,
            parentId: activeNode.id,
            title: artifact.title
          })
        })
      );

      const firstBlockId = newNode.blocks[0]?.id;
      if (firstBlockId) {
        await parseJson(
          await fetch(`/api/blocks/${firstBlockId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content: artifact.content })
          })
        );
      } else {
        await parseJson(
          await fetch("/api/blocks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nodeId: newNode.id, content: artifact.content })
          })
        );
      }

      await parseJson(
        await fetch(`/api/session-artifacts/${artifact.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "promoted" })
        })
      );

      await fetchTree(activeProjectId, activeNode.id);
      await loadSessionDetail(activeSessionId);
      await loadSessionSummaries(activeSessionId);
    } catch (requestError) {
      setChatError(requestError instanceof Error ? requestError.message : "Failed to promote artifact to a child node");
    } finally {
      setArtifactBusyId(null);
    }
  };

  const setMode = (mode: GraphInteractionMode) => {
    setGraphMode(mode);
    setPendingConnectionSourceId(null);
    if (mode !== "select") {
      setSelectedGraphEdgeId(null);
    }
  };

  return (
    <main className="min-h-screen p-5 md:p-7">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.thinktree.json"
        className="hidden"
        onChange={(event) => {
          void importCurrentProject(event);
        }}
      />

      <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-[1820px] flex-col gap-4 rounded-[28px] border border-white/70 bg-white/55 p-4 shadow-panel backdrop-blur md:p-5">
        <header className="flex flex-col justify-between gap-4 rounded-[24px] bg-ink px-5 py-5 text-white md:flex-row md:items-end">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.3em] text-white/55">ThinkTree / Phase 1+</p>
            <h1 className="font-serif text-3xl leading-none md:text-4xl">Hybrid Tree + Graph Workspace</h1>
            <p className="max-w-3xl text-sm text-white/72">
              Tree structure still defines the knowledge outline, while semantic graph relations and draggable node positions are stored separately for future knowledge-map expansion.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void fetchProjects(activeProjectId)}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm text-white transition hover:bg-white/15"
            >
              <RefreshCw size={16} />
              Refresh
            </button>
            <button
              type="button"
              onClick={exportCurrentProject}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm text-white transition hover:bg-white/15"
            >
              <Download size={16} />
              Save Project
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm text-white transition hover:bg-white/15"
            >
              <Upload size={16} />
              Load Project
            </button>
            <button
              type="button"
              onClick={() => void createProject()}
              className="inline-flex items-center gap-2 rounded-full bg-clay px-4 py-2 text-sm font-semibold text-ink transition hover:brightness-105"
            >
              <FolderPlus size={16} />
              New Project
            </button>
          </div>
        </header>

        {error ? (
          <div className="rounded-2xl border border-signal/20 bg-signal/10 px-4 py-3 text-sm text-signal">{error}</div>
        ) : null}

        <section className="flex min-h-[780px] flex-1 overflow-hidden rounded-[26px] border border-white/70 bg-white/35">
          <aside
            className="shrink-0 border-r border-white/70 bg-paper/92 p-4 shadow-panel"
            style={{ width: leftPanelWidth }}
          >
            <div className="flex h-full min-h-0 flex-col overflow-hidden">
              <div className="shrink-0">
                <p className="text-xs uppercase tracking-[0.25em] text-ink/45">Projects</p>
                <h2 className="text-lg font-semibold text-ink">Workspace</h2>
                <p className="mt-1 text-xs text-ink/55">Projects live here, and the selected project exposes its indexed node outline below.</p>
              </div>

              <div className="scrollbar-thin mt-4 max-h-[38%] shrink-0 overflow-auto pr-1">
                <div className="space-y-2">
                  {projects.map((project) => (
                    <div
                      key={project.id}
                      className={clsx(
                        "group rounded-2xl border px-3 py-3 transition",
                        project.id === activeProjectId
                          ? "border-pine bg-pine/10"
                          : "border-transparent bg-white/72 hover:border-moss/35 hover:bg-white"
                      )}
                    >
                      <button type="button" onClick={() => setActiveProjectId(project.id)} className="w-full text-left">
                        <p className="truncate text-sm font-semibold text-ink">{project.title}</p>
                        <p className="mt-1 text-xs text-ink/55">{project._count?.nodes ?? 0} nodes</p>
                      </button>

                      <div className="mt-3 flex justify-end gap-1 opacity-0 transition group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => void renameProject(project)}
                          className="rounded-full p-2 text-ink/50 hover:bg-moss/10 hover:text-pine"
                          aria-label="Rename project"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteProject(project)}
                          className="rounded-full p-2 text-ink/50 hover:bg-signal/10 hover:text-signal"
                          aria-label="Delete project"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {!projects.length && !isLoading ? (
                  <div className="mt-2 rounded-2xl border border-dashed border-moss/30 bg-white/70 p-4 text-sm text-ink/65">
                    No project yet. Create one first and the app will also create a default root node.
                  </div>
                ) : null}
              </div>

              <div className="mt-5 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-white/70 bg-white/55 p-3">
                <div className="shrink-0">
                  <p className="text-xs uppercase tracking-[0.22em] text-ink/45">Index</p>
                  <h3 className="text-base font-semibold text-ink">{currentProject?.title ?? "Node Outline"}</h3>
                  <p className="mt-1 text-xs text-ink/55">Use this folder-style tree for depth-first reading and to jump to the matching graph node.</p>
                </div>

                <div className="scrollbar-thin mt-3 min-h-0 flex-1 overflow-auto pr-1">
                  {activeTree?.tree?.length ? (
                    <OutlineTree
                      nodes={activeTree.tree}
                      activeNodeId={activeNodeId}
                      collapsedIds={collapsedNodeIds}
                      onToggleCollapse={toggleCollapse}
                      onSelect={handleSelectNode}
                    />
                  ) : (
                    <div className="rounded-2xl border border-dashed border-moss/30 bg-white/70 p-4 text-sm text-ink/65">
                      Once a project has nodes, the outline will appear here with indexed levels like 1, 1.1, 1.2.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </aside>

          <ResizeHandle onMouseDown={startProjectsResize} className="bg-white/55" />

          <section className="flex min-w-0 shrink-0 flex-col overflow-hidden bg-paper/90" style={{ width: graphPanelWidth }}>
            <div className="flex items-start justify-between gap-4 border-b border-moss/10 px-4 py-4">
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-ink/45">Graph</p>
                <h2 className="text-lg font-semibold text-ink">{currentProject?.title ?? "No project selected"}</h2>
                <p className="mt-1 text-xs text-ink/55">
                  Drag nodes in Select mode. Drag empty canvas to pan. Use the in-canvas zoom controls or Ctrl/Cmd + wheel to scale the full map.
                </p>
                <p className="mt-2 text-xs text-ink/45">
                  {pendingConnectionSourceId
                    ? `Connecting from ${outlineLookup.get(pendingConnectionSourceId)?.path ?? pendingConnectionSourceId}. Click a target node to finish.`
                    : selectedGraphEdge
                      ? `Selected relation: ${selectedGraphEdge.relationType}`
                      : `${activeTree?.graphEdges.length ?? 0} semantic relation(s) stored separately from the tree.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMode("select")}
                  className={clsx(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm transition",
                    graphMode === "select"
                      ? "border-pine bg-pine/10 text-pine"
                      : "border-moss/25 bg-white text-pine hover:border-pine"
                  )}
                >
                  <MousePointer2 size={15} />
                  Select
                </button>
                <button
                  type="button"
                  onClick={() => setMode("connect-hierarchy")}
                  className={clsx(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm transition",
                    graphMode === "connect-hierarchy"
                      ? "border-pine bg-pine/10 text-pine"
                      : "border-moss/25 bg-white text-pine hover:border-pine"
                  )}
                >
                  <ArrowRight size={15} />
                  Parent -&gt; Child
                </button>
                <button
                  type="button"
                  onClick={() => setMode("connect-related")}
                  className={clsx(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm transition",
                    graphMode === "connect-related"
                      ? "border-pine bg-pine/10 text-pine"
                      : "border-moss/25 bg-white text-pine hover:border-pine"
                  )}
                >
                  <ArrowLeftRight size={15} />
                  Related &lt;-&gt;
                </button>
                {selectedGraphEdge ? (
                  <button
                    type="button"
                    onClick={() => void deleteSelectedGraphEdge()}
                    className="inline-flex items-center gap-2 rounded-full border border-signal/20 bg-white px-3 py-2 text-sm text-signal hover:border-signal"
                  >
                    <Unlink2 size={15} />
                    Delete Relation
                  </button>
                ) : null}
                {activeNode ? (
                  <button
                    type="button"
                    onClick={() => void createNode(activeNode.id)}
                    className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
                  >
                    <GitBranchPlus size={15} />
                    Add Child
                  </button>
                ) : null}
                {activeNode?.parentId ? (
                  <button
                    type="button"
                    onClick={() => void moveSelectedNodeToRoot()}
                    className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
                  >
                    <MoveUpRight size={15} />
                    Move To Root
                  </button>
                ) : null}
                {activeNode ? (
                  <button
                    type="button"
                    onClick={() => void renameNode()}
                    className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
                  >
                    <Pencil size={15} />
                    Rename
                  </button>
                ) : null}
                {activeProjectId ? (
                  <button
                    type="button"
                    onClick={() => void createNode(null)}
                    className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
                  >
                    <Plus size={15} />
                    Root Node
                  </button>
                ) : null}
              </div>
            </div>

            {activeNode ? (
              <div className="flex flex-wrap items-center gap-4 border-b border-moss/10 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-ink/45">Node Display</span>
                  <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold tracking-[0.16em] text-white">
                    {outlineLookup.get(activeNode.id)?.path ?? "-"}
                  </span>
                  <span className="text-xs text-ink/45">Live preview updates in the graph immediately.</span>
                </div>

                <label className="flex items-center gap-2 text-xs text-ink/58">
                  <span className="uppercase tracking-[0.16em]">Width</span>
                  <input
                    type="range"
                    min={180}
                    max={420}
                    step={4}
                    value={nodeWidthDraft}
                    onChange={(event) => {
                      setNodeWidthDraft(Number(event.target.value));
                    }}
                  />
                  <span className="min-w-[44px] text-right font-medium text-ink">{Math.round(nodeWidthDraft)}</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-ink/58">
                  <span className="uppercase tracking-[0.16em]">Height</span>
                  <input
                    type="range"
                    min={96}
                    max={220}
                    step={4}
                    value={nodeHeightDraft}
                    onChange={(event) => {
                      setNodeHeightDraft(Number(event.target.value));
                    }}
                  />
                  <span className="min-w-[44px] text-right font-medium text-ink">{Math.round(nodeHeightDraft)}</span>
                </label>

                <div className="flex items-center gap-2">
                  {(["rounded", "square", "pill"] as GraphNodeShape[]).map((shape) => (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => {
                        setNodeShapeDraft(shape);
                      }}
                      className={clsx(
                        "rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition",
                        nodeShapeDraft === shape
                          ? "border-pine bg-pine/10 text-pine"
                          : "border-moss/25 bg-white text-ink/70 hover:border-pine hover:text-pine"
                      )}
                    >
                      {shape}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void persistNodeDisplay()}
                  disabled={!isNodeDisplayDirty}
                  className={clsx(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-medium transition",
                    isNodeDisplayDirty
                      ? "border-moss/25 bg-white text-pine hover:border-pine"
                      : "border-moss/15 bg-white/70 text-ink/35"
                  )}
                >
                  {isNodeDisplayDirty ? "Save Node Style" : "Saved"}
                </button>
              </div>
            ) : null}

            <div className="min-h-0 flex-1">
              <GraphCanvas
                tree={activeTree?.tree ?? []}
                graphEdges={activeTree?.graphEdges ?? []}
                activeNodeId={activeNodeId}
                selectedEdgeId={selectedGraphEdgeId}
                pendingConnectionSourceId={pendingConnectionSourceId}
                interactionMode={graphMode}
                outlineLookup={outlineLookup}
                onSelectNode={handleSelectNode}
                onSelectEdge={setSelectedGraphEdgeId}
                onSetPendingConnectionSource={setPendingConnectionSourceId}
                onCreateConnection={createConnection}
                onPersistNodePosition={persistNodePosition}
                nodeDisplayOverrides={liveNodeDisplayOverrides}
                containerRef={graphContainerRef}
              />
            </div>
          </section>

          <ResizeHandle onMouseDown={startGraphResize} className="bg-white/55" />

          <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-paper/94">
            <div className="flex items-start justify-between gap-4 border-b border-moss/10 px-4 py-4">
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-ink/45">{rightPanelMode === "chat" ? "Chat" : "Editor"}</p>
                <h2 className="text-lg font-semibold text-ink">{activeNode?.title ?? "Select a node"}</h2>
                <p className="mt-1 text-sm text-ink/55">
                  {rightPanelMode === "chat"
                    ? "Node-attached sessions live here so you can converse, extract artifacts, and later route them into evidence or patch review."
                    : "The left-side index is now the canonical navigation surface, so this panel can focus on source and preview without losing tree context."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-full border border-moss/20 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setRightPanelMode("editor")}
                    className={clsx(
                      "rounded-full px-3 py-1.5 text-sm transition",
                      rightPanelMode === "editor" ? "bg-ink text-white" : "text-ink/60 hover:text-ink"
                    )}
                  >
                    Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanelMode("chat")}
                    className={clsx(
                      "rounded-full px-3 py-1.5 text-sm transition",
                      rightPanelMode === "chat" ? "bg-ink text-white" : "text-ink/60 hover:text-ink"
                    )}
                  >
                    Chat
                  </button>
                </div>

                {rightPanelMode === "editor" && activeNode ? (
                  <button
                    type="button"
                    onClick={() => void addBlock()}
                    className="inline-flex items-center gap-2 rounded-full border border-moss/30 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
                  >
                    <Plus size={16} />
                    Add Block
                  </button>
                ) : null}

                {rightPanelMode === "chat" && activeNode ? (
                  <button
                    type="button"
                    onClick={() => void createSession()}
                    className="inline-flex items-center gap-2 rounded-full border border-moss/30 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
                  >
                    <Plus size={16} />
                    New Chat
                  </button>
                ) : null}

                {activeNode ? (
                  <button
                    type="button"
                    onClick={() => void deleteNode()}
                    className="inline-flex items-center gap-2 rounded-full border border-signal/20 bg-white px-3 py-2 text-sm text-signal hover:border-signal"
                  >
                    <Trash2 size={16} />
                    Delete Node
                  </button>
                ) : null}
              </div>
            </div>

            <div className="min-h-0 flex flex-1 overflow-hidden">
              {rightPanelMode === "chat" ? (
                <ChatPanel
                  activeNodeTitle={activeNode?.title ?? null}
                  activeNodePath={activeNodePath}
                  sessions={sessionSummaries}
                  activeSession={activeSession}
                  provider={chatProviderDraft}
                  scopeMode={chatScopeDraft}
                  draft={chatDraft}
                  busy={isChatBusy}
                  error={chatError}
                  artifactBusyId={artifactBusyId}
                  onSelectSession={(sessionId) => {
                    setRightPanelMode("chat");
                    setActiveSessionId(sessionId);
                  }}
                  onCreateSession={() => {
                    void createSession();
                  }}
                  onProviderChange={setChatProviderDraft}
                  onScopeModeChange={setChatScopeDraft}
                  onDraftChange={setChatDraft}
                  onSend={() => {
                    void sendChatMessage();
                  }}
                  onCreateArtifact={(message, selectedText) => {
                    void createArtifactFromMessage(message, selectedText);
                  }}
                  onPromoteArtifactToBlock={(artifact) => {
                    void promoteArtifactToBlock(artifact);
                  }}
                  onPromoteArtifactToChildNode={(artifact) => {
                    void promoteArtifactToChildNode(artifact);
                  }}
                />
              ) : (
                <div className="scrollbar-thin min-w-0 flex-1 overflow-auto p-4">
                  {activeNode ? (
                    <div className="space-y-4">
                      <div className="rounded-[22px] border border-white bg-white/72 px-4 py-3">
                        <div className="flex flex-wrap items-center gap-3 text-sm text-ink/58">
                          <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold tracking-[0.16em] text-white">
                            {activeNodePath ?? "-"}
                          </span>
                          <span>{activeNode.children.length} children</span>
                          <span>{activeNode.blocks.length} blocks</span>
                          <span>{activeTree?.graphEdges.length ?? 0} semantic edges</span>
                          <span>Use the left index for structure, and keep this area for content-heavy editing.</span>
                        </div>
                      </div>

                      {activeNode.blocks.map((block) => (
                        <BlockEditorCard
                          key={block.id}
                          block={block}
                          sourceRatio={sourceRatio}
                          onResizeStart={startSourceResize}
                          onSave={updateBlock}
                          onDelete={removeBlock}
                        />
                      ))}
                    </div>
                  ) : selectedGraphEdge ? (
                    <div className="rounded-[24px] border border-white bg-white/72 p-6 text-sm text-ink/65">
                      <p className="text-base font-semibold text-ink">Graph Relation</p>
                      <p className="mt-2">Type: {selectedGraphEdge.relationType}</p>
                      <p className="mt-1">Direction: {selectedGraphEdge.direction}</p>
                      <p className="mt-1">Label: {selectedGraphEdge.label ?? "(none)"}</p>
                      <p className="mt-4 text-ink/55">Use Select mode and the delete relation button in the graph toolbar if you want to remove it.</p>
                    </div>
                  ) : (
                    <div className="rounded-[24px] border border-dashed border-moss/30 bg-white/70 p-6 text-sm text-ink/65">
                      Select a node in the graph or the left-side index to edit its Markdown blocks, or select a semantic graph edge to inspect it.
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </section>

        {isLoading ? (
          <div className="pointer-events-none fixed inset-x-0 top-4 z-50 mx-auto flex w-fit items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm text-white shadow-panel">
            <Loader2 size={16} className="animate-spin" />
            Syncing workspace...
          </div>
        ) : null}
      </div>
    </main>
  );
}
