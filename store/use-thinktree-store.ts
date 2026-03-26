"use client";

import { create } from "zustand";
import type { ProjectSummary, ProjectTreeResponse } from "@/lib/types";
import { findNodeById } from "@/lib/utils";

type ThinkTreeStore = {
  projects: ProjectSummary[];
  activeProjectId: string | null;
  activeNodeId: string | null;
  activeTree: ProjectTreeResponse | null;
  isLoading: boolean;
  error: string | null;
  setProjects: (projects: ProjectSummary[]) => void;
  setActiveProjectId: (projectId: string | null) => void;
  setActiveTree: (tree: ProjectTreeResponse | null) => void;
  setActiveNodeId: (nodeId: string | null) => void;
  setLoading: (value: boolean) => void;
  setError: (message: string | null) => void;
  getActiveNodeTitle: () => string;
};

export const useThinkTreeStore = create<ThinkTreeStore>((set, get) => ({
  projects: [],
  activeProjectId: null,
  activeNodeId: null,
  activeTree: null,
  isLoading: false,
  error: null,
  setProjects: (projects) => set({ projects }),
  setActiveProjectId: (activeProjectId) => set({ activeProjectId }),
  setActiveTree: (activeTree) => set({ activeTree }),
  setActiveNodeId: (activeNodeId) => set({ activeNodeId }),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
  getActiveNodeTitle: () => {
    const { activeNodeId, activeTree } = get();
    if (!activeNodeId || !activeTree) {
      return "";
    }
    return findNodeById(activeTree.tree, activeNodeId)?.title ?? "";
  }
}));
