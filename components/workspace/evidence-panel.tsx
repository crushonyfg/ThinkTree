"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import clsx from "clsx";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { ExternalLink, Link2, Plus, Save, Search, Trash2, Unlink2, Upload } from "lucide-react";
import type { EvidenceKind, EvidenceLinkRole, EvidenceRecord, EvidenceStorageMode } from "@/lib/types";
import { normalizeMathMarkdown } from "./utils";

const EVIDENCE_KIND_OPTIONS: EvidenceKind[] = [
  "imported_material",
  "file_ref",
  "path_ref",
  "chat_excerpt",
  "external_link"
];

const EVIDENCE_ROLE_OPTIONS: EvidenceLinkRole[] = ["supports", "context", "reference", "derived"];

function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function clipText(value: string, max = 170) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "No content yet.";
  }
  if (normalized.length <= max) {
    return normalized;
  }
  return `${normalized.slice(0, max - 3).trimEnd()}...`;
}

function formatBytes(value: number | null) {
  if (!value || value <= 0) {
    return null;
  }

  if (value < 1024) {
    return `${value} B`;
  }
  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function getStorageLabel(storageMode: EvidenceStorageMode | string) {
  switch (storageMode) {
    case "managed_file":
      return "managed file";
    case "linked_file":
      return "linked path";
    case "external_link":
      return "external link";
    default:
      return "inline";
  }
}

export function EvidencePanel({
  activeNodeTitle,
  activeNodePath,
  projectTitle,
  projectEvidence,
  linkedEvidence,
  busy,
  error,
  onCreateEvidence,
  onImportManagedFile,
  onSearchEvidence,
  onAttachEvidence,
  onDetachEvidence,
  onSaveEvidence,
  onDeleteEvidence,
  onPromoteEvidenceToNode,
  selectedEvidenceId,
  onSelectEvidence
}: {
  activeNodeTitle: string | null;
  activeNodePath: string | null;
  projectTitle: string | null;
  projectEvidence: EvidenceRecord[];
  linkedEvidence: EvidenceRecord[];
  busy: boolean;
  error: string | null;
  onCreateEvidence: (input: {
    title: string;
    kind: EvidenceKind;
    content: string;
    sourcePath: string;
    sourceUrl: string;
    role: EvidenceLinkRole;
    note: string;
  }) => Promise<EvidenceRecord | null>;
  onImportManagedFile: (input: {
    file: File;
    title: string;
    role: EvidenceLinkRole;
    note: string;
  }) => Promise<EvidenceRecord | null>;
  onSearchEvidence: (query: string) => Promise<EvidenceRecord[]>;
  onAttachEvidence: (evidenceId: string, role: EvidenceLinkRole, note: string) => Promise<EvidenceRecord | null>;
  onDetachEvidence: (evidenceId: string) => Promise<EvidenceRecord | null>;
  onSaveEvidence: (evidenceId: string, input: {
    title: string;
    kind: EvidenceKind;
    content: string;
    sourcePath: string;
    sourceUrl: string;
  }) => Promise<EvidenceRecord | null>;
  onDeleteEvidence: (evidenceId: string) => Promise<boolean>;
  onPromoteEvidenceToNode: (evidenceId: string) => Promise<boolean>;
  selectedEvidenceId: string | null;
  onSelectEvidence: (evidenceId: string | null) => void;
}) {
  const managedFileInputRef = useRef<HTMLInputElement>(null);
  const [createTitle, setCreateTitle] = useState("");
  const [createKind, setCreateKind] = useState<EvidenceKind>("imported_material");
  const [createContent, setCreateContent] = useState("");
  const [createSourcePath, setCreateSourcePath] = useState("");
  const [createSourceUrl, setCreateSourceUrl] = useState("");
  const [createRole, setCreateRole] = useState<EvidenceLinkRole>("supports");
  const [createNote, setCreateNote] = useState("");
  const [managedTitle, setManagedTitle] = useState("");
  const [managedRole, setManagedRole] = useState<EvidenceLinkRole>("supports");
  const [managedNote, setManagedNote] = useState("");
  const [managedFile, setManagedFile] = useState<File | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [searchDraft, setSearchDraft] = useState("");
  const [searchResults, setSearchResults] = useState<EvidenceRecord[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [detailTitle, setDetailTitle] = useState("");
  const [detailKind, setDetailKind] = useState<EvidenceKind>("imported_material");
  const [detailContent, setDetailContent] = useState("");
  const [detailSourcePath, setDetailSourcePath] = useState("");
  const [detailSourceUrl, setDetailSourceUrl] = useState("");
  const [detailStatus, setDetailStatus] = useState<"idle" | "dirty" | "saving" | "saved">("idle");
  const [livePreview, setLivePreview] = useState<string | null>(null);
  const [livePreviewStatus, setLivePreviewStatus] = useState<"idle" | "loading" | "ready" | "missing" | "unsupported">("idle");
  const [livePreviewMessage, setLivePreviewMessage] = useState<string | null>(null);

  const linkedEvidenceIds = useMemo(() => new Set(linkedEvidence.map((evidence) => evidence.id)), [linkedEvidence]);
  const combinedEvidence = useMemo(() => {
    const byId = new Map<string, EvidenceRecord>();
    [...projectEvidence, ...linkedEvidence, ...searchResults].forEach((evidence) => {
      byId.set(evidence.id, evidence);
    });
    return Array.from(byId.values());
  }, [linkedEvidence, projectEvidence, searchResults]);

  const selectedEvidence =
    combinedEvidence.find((evidence) => evidence.id === selectedEvidenceId) ??
    linkedEvidence[0] ??
    searchResults[0] ??
    null;

  const previewMarkdown = selectedEvidence?.storageMode === "managed_file" ? livePreview ?? detailContent : detailContent;

  useEffect(() => {
    if (selectedEvidenceId && combinedEvidence.some((evidence) => evidence.id === selectedEvidenceId)) {
      return;
    }
    onSelectEvidence(linkedEvidence[0]?.id ?? searchResults[0]?.id ?? projectEvidence[0]?.id ?? null);
  }, [combinedEvidence, linkedEvidence, onSelectEvidence, projectEvidence, searchResults, selectedEvidenceId]);

  useEffect(() => {
    if (!selectedEvidence) {
      setDetailTitle("");
      setDetailKind("imported_material");
      setDetailContent("");
      setDetailSourcePath("");
      setDetailSourceUrl("");
      setDetailStatus("idle");
      return;
    }

    setDetailTitle(selectedEvidence.title);
    setDetailKind(
      selectedEvidence.kind === "file_ref" ||
        selectedEvidence.kind === "path_ref" ||
        selectedEvidence.kind === "chat_excerpt" ||
        selectedEvidence.kind === "external_link"
        ? selectedEvidence.kind
        : "imported_material"
    );
    setDetailContent(selectedEvidence.content);
    setDetailSourcePath(selectedEvidence.sourcePath ?? "");
    setDetailSourceUrl(selectedEvidence.sourceUrl ?? "");
    setDetailStatus("idle");
  }, [selectedEvidence]);

  useEffect(() => {
    if (!selectedEvidence || selectedEvidence.storageMode !== "managed_file" || !selectedEvidence.contentUrl) {
      setLivePreview(null);
      setLivePreviewStatus("idle");
      setLivePreviewMessage(null);
      return;
    }

    let ignore = false;
    setLivePreview(null);
    setLivePreviewStatus("loading");
    setLivePreviewMessage(null);

    void (async () => {
      try {
        const response = await fetch(selectedEvidence.contentUrl + "?maxChars=120000", { cache: "no-store" });
        const payload = (await response.json()) as { content?: string; message?: string };

        if (!response.ok) {
          if (ignore) {
            return;
          }
          setLivePreviewStatus(response.status === 404 ? "missing" : "unsupported");
          setLivePreviewMessage(payload.message ?? "Could not load live file content.");
          return;
        }

        if (!ignore) {
          setLivePreview(typeof payload.content === "string" ? payload.content : "");
          setLivePreviewStatus("ready");
        }
      } catch (requestError) {
        if (!ignore) {
          setLivePreviewStatus("unsupported");
          setLivePreviewMessage(requestError instanceof Error ? requestError.message : "Could not load live file content.");
        }
      }
    })();

    return () => {
      ignore = true;
    };
  }, [selectedEvidence]);

  const isDetailDirty =
    !!selectedEvidence &&
    (detailTitle.trim() !== selectedEvidence.title ||
      detailKind !== selectedEvidence.kind ||
      detailContent !== selectedEvidence.content ||
      detailSourcePath.trim() !== (selectedEvidence.sourcePath ?? "") ||
      detailSourceUrl.trim() !== (selectedEvidence.sourceUrl ?? ""));

  if (!activeNodeTitle && !selectedEvidence) {
    return (
      <div className="rounded-[24px] border border-dashed border-moss/30 bg-white/70 p-6 text-sm text-ink/65">
        Select a node first. Evidence stays attached at the node level so future retrieval, patching, and review flows can ground themselves in the right part of the project.
      </div>
    );
  }

  const handleManagedFileSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const nextFile = event.target.files?.[0] ?? null;
    setManagedFile(nextFile);
  };

  const handleImportManagedFile = async () => {
    if (!managedFile) {
      window.alert("Choose a file first.");
      return;
    }

    setImportBusy(true);
    try {
      const created = await onImportManagedFile({
        file: managedFile,
        title: managedTitle.trim(),
        role: managedRole,
        note: managedNote.trim()
      });

      if (!created) {
        return;
      }

      setManagedTitle("");
      setManagedRole("supports");
      setManagedNote("");
      setManagedFile(null);
      if (managedFileInputRef.current) {
        managedFileInputRef.current.value = "";
      }
      onSelectEvidence(created.id);
    } finally {
      setImportBusy(false);
    }
  };

  const handleCreateEvidence = async () => {
    const created = await onCreateEvidence({
      title: createTitle.trim(),
      kind: createKind,
      content: createContent,
      sourcePath: createSourcePath.trim(),
      sourceUrl: createSourceUrl.trim(),
      role: createRole,
      note: createNote.trim()
    });

    if (!created) {
      return;
    }

    setCreateTitle("");
    setCreateKind("imported_material");
    setCreateContent("");
    setCreateSourcePath("");
    setCreateSourceUrl("");
    setCreateRole("supports");
    setCreateNote("");
    onSelectEvidence(created.id);
  };

  const handleSearch = async () => {
    const query = searchDraft.trim();
    if (!query) {
      setSearchResults([]);
      return;
    }

    setSearchBusy(true);
    try {
      const results = await onSearchEvidence(query);
      setSearchResults(results);
      if (results[0] && !selectedEvidenceId) {
        onSelectEvidence(results[0].id);
      }
    } finally {
      setSearchBusy(false);
    }
  };

  const handleAttachEvidence = async (evidence: EvidenceRecord, role: EvidenceLinkRole, note: string) => {
    const updated = await onAttachEvidence(evidence.id, role, note);
    if (!updated) {
      return;
    }

    setSearchResults((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    onSelectEvidence(updated.id);
  };

  const handleDetachEvidence = async (evidence: EvidenceRecord) => {
    const updated = await onDetachEvidence(evidence.id);
    if (!updated) {
      return;
    }

    setSearchResults((current) => {
      const next = [...current];
      const index = next.findIndex((item) => item.id === updated.id);
      if (index >= 0) {
        next[index] = updated;
      } else {
        next.unshift(updated);
      }
      return next;
    });
  };

  const handleSaveEvidence = async () => {
    if (!selectedEvidence) {
      return;
    }

    setDetailStatus("saving");
    const updated = await onSaveEvidence(selectedEvidence.id, {
      title: detailTitle.trim() || "Untitled Evidence",
      kind: detailKind,
      content: detailContent,
      sourcePath: detailSourcePath.trim(),
      sourceUrl: detailSourceUrl.trim()
    });

    if (!updated) {
      setDetailStatus("dirty");
      return;
    }

    setSearchResults((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    onSelectEvidence(updated.id);
    setDetailStatus("saved");
  };

  const handleDeleteEvidence = async () => {
    if (!selectedEvidence) {
      return;
    }

    const confirmed = window.confirm(`Delete evidence "${selectedEvidence.title}" from the project?`);
    if (!confirmed) {
      return;
    }

    const deleted = await onDeleteEvidence(selectedEvidence.id);
    if (!deleted) {
      return;
    }

    setSearchResults((current) => current.filter((item) => item.id !== selectedEvidence.id));
    onSelectEvidence(selectedEvidenceId === selectedEvidence.id ? null : selectedEvidenceId);
  };

  const handlePromoteEvidenceToNode = async () => {
    if (!selectedEvidence) {
      return;
    }

    await onPromoteEvidenceToNode(selectedEvidence.id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <div className="rounded-[24px] border border-white bg-white/82 px-4 py-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-ink/58">
              <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold tracking-[0.16em] text-white">
                {activeNodePath ?? "-"}
              </span>
              <span>{linkedEvidence.length} linked evidence item(s)</span>
              <span>{searchResults.length} project search result(s)</span>
            </div>
            <h3 className="mt-2 text-lg font-semibold text-ink">{activeNodeTitle}</h3>
            <p className="mt-1 text-sm text-ink/58">
              Ground this node with files, paths, chat excerpts, imported notes, and external references from <span className="font-medium text-pine">{projectTitle ?? "the current project"}</span>.
            </p>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-signal/20 bg-signal/10 px-4 py-3 text-sm text-signal">{error}</div>
      ) : null}

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(320px,0.95fr)_minmax(0,1.15fr)]">
        <div className="scrollbar-thin flex min-h-0 flex-col gap-4 overflow-auto pr-1">
          <div className="rounded-[24px] border border-white bg-white/82 p-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-ink/45">
              <Upload size={13} />
              Managed File Import
            </div>
            <p className="mt-2 text-sm leading-6 text-ink/58">
              Import a real file into this project&apos;s managed evidence directory so future retrieval can rely on a stable project-local copy.
            </p>
            <input ref={managedFileInputRef} type="file" className="hidden" onChange={handleManagedFileSelection} />
            <div className="mt-3 space-y-3">
              <input
                value={managedTitle}
                onChange={(event) => setManagedTitle(event.target.value)}
                placeholder="Optional display title"
                className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
              />

              <div className="grid gap-3 md:grid-cols-2">
                <label className="text-xs text-ink/55">
                  <span className="mb-2 block uppercase tracking-[0.16em]">Attach Role</span>
                  <select
                    value={managedRole}
                    onChange={(event) => setManagedRole(event.target.value as EvidenceLinkRole)}
                    className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
                  >
                    {EVIDENCE_ROLE_OPTIONS.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="text-xs text-ink/55">
                  <span className="mb-2 block uppercase tracking-[0.16em]">Selected File</span>
                  <div className="rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink/68">
                    {managedFile?.name ?? "No file selected yet"}
                  </div>
                </div>
              </div>

              <input
                value={managedNote}
                onChange={(event) => setManagedNote(event.target.value)}
                placeholder="Optional note about why this file matters here"
                className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => managedFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-4 py-2 text-sm text-pine hover:border-pine"
                >
                  <Upload size={15} />
                  Choose File
                </button>
                <button
                  type="button"
                  onClick={() => void handleImportManagedFile()}
                  disabled={busy || importBusy || !managedFile}
                  className={clsx(
                    "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
                    busy || importBusy || !managedFile ? "bg-ink/12 text-ink/35" : "bg-ink text-white hover:brightness-105"
                  )}
                >
                  <Upload size={15} />
                  {importBusy ? "Importing..." : "Import Into Project"}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-[24px] border border-white bg-white/82 p-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-ink/45">
              <Plus size={13} />
              New Evidence
            </div>
            <div className="mt-3 space-y-3">
              <input
                value={createTitle}
                onChange={(event) => setCreateTitle(event.target.value)}
                placeholder="Evidence title"
                className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
              />

              <div className="grid gap-3 md:grid-cols-2">
                <label className="text-xs text-ink/55">
                  <span className="mb-2 block uppercase tracking-[0.16em]">Kind</span>
                  <select
                    value={createKind}
                    onChange={(event) => setCreateKind(event.target.value as EvidenceKind)}
                    className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
                  >
                    {EVIDENCE_KIND_OPTIONS.map((kind) => (
                      <option key={kind} value={kind}>
                        {kind}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs text-ink/55">
                  <span className="mb-2 block uppercase tracking-[0.16em]">Attach Role</span>
                  <select
                    value={createRole}
                    onChange={(event) => setCreateRole(event.target.value as EvidenceLinkRole)}
                    className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
                  >
                    {EVIDENCE_ROLE_OPTIONS.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <input
                value={createSourcePath}
                onChange={(event) => setCreateSourcePath(event.target.value)}
                placeholder="Absolute file or directory path (optional)"
                className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
              />

              <input
                value={createSourceUrl}
                onChange={(event) => setCreateSourceUrl(event.target.value)}
                placeholder="External URL (optional)"
                className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
              />

              <textarea
                value={createContent}
                onChange={(event) => setCreateContent(event.target.value)}
                placeholder="Paste evidence content, summary notes, or the exact excerpt you want to preserve."
                className="min-h-[180px] w-full resize-y rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm leading-7 text-ink outline-none transition focus:border-pine"
              />

              <input
                value={createNote}
                onChange={(event) => setCreateNote(event.target.value)}
                placeholder="Optional note about why this evidence is attached here"
                className="w-full rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
              />

              <button
                type="button"
                onClick={() => void handleCreateEvidence()}
                disabled={busy}
                className={clsx(
                  "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
                  busy ? "bg-ink/12 text-ink/35" : "bg-ink text-white hover:brightness-105"
                )}
              >
                <Plus size={15} />
                {busy ? "Creating..." : "Create Evidence"}
              </button>
            </div>
          </div>

          <div className="rounded-[24px] border border-white bg-white/82 p-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-ink/45">
              <Search size={13} />
              Search Project Evidence
            </div>

            <div className="mt-3 flex gap-3">
              <input
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleSearch();
                  }
                }}
                placeholder="Search by title, content, path, URL, or filename"
                className="min-w-0 flex-1 rounded-2xl border border-moss/18 bg-paper/72 px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
              />
              <button
                type="button"
                onClick={() => void handleSearch()}
                disabled={searchBusy}
                className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-4 py-2 text-sm text-pine hover:border-pine disabled:border-moss/15 disabled:text-ink/35"
              >
                <Search size={15} />
                {searchBusy ? "Searching..." : "Search"}
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {searchResults.length ? (
                searchResults.map((evidence) => {
                  const isLinked = linkedEvidenceIds.has(evidence.id);
                  return (
                    <div
                      key={evidence.id}
                      className={clsx(
                        "rounded-[20px] border p-4 transition",
                        selectedEvidence?.id === evidence.id
                          ? "border-pine bg-pine/10"
                          : "border-moss/16 bg-paper/72"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectEvidence(evidence.id)}
                        className="w-full text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-ink/45">
                          <span>{evidence.kind}</span>
                          <span>{getStorageLabel(evidence.storageMode)}</span>
                          {evidence.storageMode === "managed_file" ? <span>{evidence.fileExists ? "available" : "missing"}</span> : null}
                          {isLinked ? <span className="rounded-full bg-pine/12 px-2 py-1 text-pine">linked</span> : null}
                        </div>
                        <p className="mt-2 text-sm font-semibold text-ink">{evidence.title}</p>
                        <p className="mt-1 text-xs leading-6 text-ink/58">{evidence.storageMode === "managed_file" ? clipText(evidence.originalFilename ?? evidence.content) : clipText(evidence.content)}</p>
                      </button>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {isLinked ? (
                          <span className="rounded-full border border-moss/20 bg-white px-3 py-1.5 text-xs text-ink/55">
                            Already attached to this node
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleAttachEvidence(evidence, "context", "")}
                            disabled={busy}
                            className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-1.5 text-xs text-pine hover:border-pine disabled:border-moss/15 disabled:text-ink/35"
                          >
                            <Link2 size={12} />
                            Attach
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-[20px] border border-dashed border-moss/25 bg-paper/65 p-4 text-sm text-ink/58">
                  Search results will appear here. This is the project-wide attachment surface for reusing evidence across multiple nodes.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-[24px] border border-white bg-white/82 p-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
            <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Linked To This Node</p>
            <div className="mt-3 space-y-3">
              {linkedEvidence.length ? (
                linkedEvidence.map((evidence) => (
                  <button
                    key={evidence.id}
                    type="button"
                    onClick={() => onSelectEvidence(evidence.id)}
                    className={clsx(
                      "w-full rounded-[20px] border p-4 text-left transition",
                      selectedEvidence?.id === evidence.id
                        ? "border-pine bg-pine/10"
                        : "border-moss/16 bg-paper/72 hover:border-pine/40"
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-ink/45">
                      <span>{evidence.kind}</span>
                      <span>{getStorageLabel(evidence.storageMode)}</span>
                      {evidence.storageMode === "managed_file" ? <span>{evidence.fileExists ? "available" : "missing"}</span> : null}
                      <span>{evidence.links.filter((link) => link.nodePath === activeNodePath).length || 1} link(s) here</span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-ink">{evidence.title}</p>
                    <p className="mt-1 text-xs leading-6 text-ink/58">{evidence.storageMode === "managed_file" ? clipText(evidence.originalFilename ?? evidence.content) : clipText(evidence.content)}</p>
                    <p className="mt-2 text-[11px] text-ink/45">Updated {formatTimestamp(evidence.updatedAt)}</p>
                  </button>
                ))
              ) : (
                <div className="rounded-[20px] border border-dashed border-moss/25 bg-paper/65 p-4 text-sm text-ink/58">
                  No evidence is attached to this node yet. Create one above, or import a managed file into the project storage and attach it here.
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-col rounded-[24px] border border-white bg-white/82 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
          <div className="border-b border-moss/10 px-4 py-3">
            <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Evidence Detail</p>
            <p className="mt-1 text-sm text-ink/58">
              Select any linked or searched evidence to inspect it, edit its stored content, or detach it from the current node.
            </p>
          </div>

          <div className="scrollbar-thin min-h-0 flex-1 overflow-auto px-4 py-4">
            {selectedEvidence ? (
              <div className="space-y-4">
                <div className="rounded-[22px] border border-moss/16 bg-paper/72 p-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.14em] text-ink/45">
                    <span>{selectedEvidence.kind}</span>
                    <span>{getStorageLabel(selectedEvidence.storageMode)}</span>
                    {selectedEvidence.storageMode === "managed_file" ? <span>{selectedEvidence.fileExists ? "file available" : "file missing"}</span> : null}
                    <span>{selectedEvidence.linkedNodeCount} linked node(s)</span>
                  </div>

                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <label className="text-xs text-ink/55">
                      <span className="mb-2 block uppercase tracking-[0.16em]">Title</span>
                      <input
                        value={detailTitle}
                        onChange={(event) => {
                          setDetailTitle(event.target.value);
                          setDetailStatus("dirty");
                        }}
                        className="w-full rounded-2xl border border-moss/18 bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
                      />
                    </label>

                    <label className="text-xs text-ink/55">
                      <span className="mb-2 block uppercase tracking-[0.16em]">Kind</span>
                      <select
                        value={detailKind}
                        onChange={(event) => {
                          setDetailKind(event.target.value as EvidenceKind);
                          setDetailStatus("dirty");
                        }}
                        className="w-full rounded-2xl border border-moss/18 bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
                      >
                        {EVIDENCE_KIND_OPTIONS.map((kind) => (
                          <option key={kind} value={kind}>
                            {kind}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <label className="text-xs text-ink/55">
                      <span className="mb-2 block uppercase tracking-[0.16em]">Source Path</span>
                      <input
                        value={detailSourcePath}
                        onChange={(event) => {
                          setDetailSourcePath(event.target.value);
                          setDetailStatus("dirty");
                        }}
                        className="w-full rounded-2xl border border-moss/18 bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
                      />
                    </label>

                    <label className="text-xs text-ink/55">
                      <span className="mb-2 block uppercase tracking-[0.16em]">Source URL</span>
                      <input
                        value={detailSourceUrl}
                        onChange={(event) => {
                          setDetailSourceUrl(event.target.value);
                          setDetailStatus("dirty");
                        }}
                        className="w-full rounded-2xl border border-moss/18 bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-pine"
                      />
                    </label>
                  </div>

                  {selectedEvidence.storageMode === "managed_file" ? (
                    <div className="mt-3 rounded-2xl border border-moss/16 bg-white px-4 py-3 text-sm text-ink/65">
                      <p>Managed file: <span className="font-medium text-ink">{selectedEvidence.originalFilename ?? "(unnamed file)"}</span></p>
                      {selectedEvidence.managedPath ? <p className="mt-1">Managed path: {selectedEvidence.managedPath}</p> : null}
                      {formatBytes(selectedEvidence.fileSizeBytes) ? <p className="mt-1">File size: {formatBytes(selectedEvidence.fileSizeBytes)}</p> : null}
                    </div>
                  ) : null}

                  <label className="mt-3 block text-xs text-ink/55">
                    <span className="mb-2 block uppercase tracking-[0.16em]">{selectedEvidence.storageMode === "managed_file" ? "Snapshot / Notes" : "Stored Content"}</span>
                    <textarea
                      value={detailContent}
                      onChange={(event) => {
                        setDetailContent(event.target.value);
                        setDetailStatus("dirty");
                      }}
                      className="min-h-[220px] w-full resize-y rounded-2xl border border-moss/18 bg-white px-4 py-3 text-sm leading-7 text-ink outline-none transition focus:border-pine"
                    />
                  </label>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveEvidence()}
                      disabled={busy || !isDetailDirty}
                      className={clsx(
                        "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
                        busy || !isDetailDirty
                          ? "bg-ink/12 text-ink/35"
                          : "bg-ink text-white hover:brightness-105"
                      )}
                    >
                      <Save size={15} />
                      {detailStatus === "saving" ? "Saving..." : detailStatus === "saved" ? "Saved" : "Save Evidence"}
                    </button>

                    {linkedEvidenceIds.has(selectedEvidence.id) ? (
                      <button
                        type="button"
                        onClick={() => void handleDetachEvidence(selectedEvidence)}
                        disabled={busy}
                        className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-4 py-2 text-sm text-pine hover:border-pine disabled:border-moss/15 disabled:text-ink/35"
                      >
                        <Unlink2 size={15} />
                        Detach From Node
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleAttachEvidence(selectedEvidence, "context", "")}
                        disabled={busy}
                        className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-4 py-2 text-sm text-pine hover:border-pine disabled:border-moss/15 disabled:text-ink/35"
                      >
                        <Link2 size={15} />
                        Attach To Node
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handlePromoteEvidenceToNode()}
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-4 py-2 text-sm text-pine hover:border-pine disabled:border-moss/15 disabled:text-ink/35"
                    >
                      <Plus size={15} />
                      Promote To Node
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDeleteEvidence()}
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-full border border-signal/20 bg-white px-4 py-2 text-sm text-signal hover:border-signal disabled:border-moss/15 disabled:text-ink/35"
                    >
                      <Trash2 size={15} />
                      Delete Evidence
                    </button>
                  </div>
                </div>

                <div className="rounded-[22px] border border-moss/16 bg-paper/72 p-4">
                  <div className="flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.16em] text-ink/45">
                    <span>{selectedEvidence.linkedNodeCount} linked node(s)</span>
                    <span>Updated {formatTimestamp(selectedEvidence.updatedAt)}</span>
                    {selectedEvidence.downloadUrl ? (
                      <a
                        href={selectedEvidence.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-pine hover:underline"
                      >
                        <ExternalLink size={12} />
                        Open Managed File
                      </a>
                    ) : null}
                    {selectedEvidence.downloadUrl ? (
                      <a
                        href={`${selectedEvidence.downloadUrl}?download=1`}
                        className="inline-flex items-center gap-1 text-pine hover:underline"
                      >
                        <ExternalLink size={12} />
                        Download Copy
                      </a>
                    ) : null}
                    {selectedEvidence.sourceUrl ? (
                      <a
                        href={selectedEvidence.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-pine hover:underline"
                      >
                        <ExternalLink size={12} />
                        Open Source URL
                      </a>
                    ) : null}
                  </div>

                  {(selectedEvidence.sourcePath || selectedEvidence.sourceUrl) ? (
                    <div className="mt-3 rounded-2xl border border-moss/16 bg-white px-4 py-3 text-sm text-ink/65">
                      {selectedEvidence.sourcePath ? <p>Path: {selectedEvidence.sourcePath}</p> : null}
                      {selectedEvidence.sourceUrl ? <p className="mt-1">URL: {selectedEvidence.sourceUrl}</p> : null}
                    </div>
                  ) : null}

                  {selectedEvidence.storageMode === "managed_file" ? (
                    <div className="mt-3 rounded-2xl border border-moss/16 bg-white px-4 py-3 text-sm text-ink/65">
                      {livePreviewStatus === "loading" ? (
                        <p>Loading current file content from the managed project storage...</p>
                      ) : livePreviewStatus === "ready" ? (
                        <p>Preview is reading the current managed file content.</p>
                      ) : livePreviewStatus === "missing" ? (
                        <p>{livePreviewMessage ?? "Managed file is missing."}</p>
                      ) : livePreviewStatus === "unsupported" ? (
                        <p>{livePreviewMessage ?? "This file cannot be previewed as text in the browser, but the managed copy is still stored."}</p>
                      ) : (
                        <p>The saved snapshot below will be used until live preview is loaded.</p>
                      )}
                    </div>
                  ) : null}

                  <div className="markdown-preview mt-4 rounded-[20px] border border-moss/16 bg-white px-4 py-4">
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {normalizeMathMarkdown(previewMarkdown.trim() ? previewMarkdown : "_No evidence content yet._")}
                    </ReactMarkdown>
                  </div>
                </div>

                <div className="rounded-[22px] border border-moss/16 bg-paper/72 p-4">
                  <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Linked Nodes</p>
                  <div className="mt-3 space-y-2">
                    {selectedEvidence.links.length ? (
                      selectedEvidence.links.map((link) => (
                        <div key={link.id} className="rounded-2xl border border-moss/16 bg-white px-4 py-3 text-sm text-ink/65">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-ink/45">
                            <span>{link.role}</span>
                            <span>{link.nodePath ?? "-"}</span>
                          </div>
                          <p className="mt-1 font-medium text-ink">{link.nodeTitle ?? "Unknown node"}</p>
                          {link.note ? <p className="mt-1 text-xs leading-6 text-ink/58">{link.note}</p> : null}
                        </div>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-dashed border-moss/25 bg-white p-4 text-sm text-ink/58">
                        This evidence is not currently linked to any node.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-[22px] border border-dashed border-moss/25 bg-paper/65 p-5 text-sm text-ink/58">
                Select a linked evidence item or run a project-wide search to inspect one here.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}