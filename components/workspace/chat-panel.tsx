import { useMemo, type KeyboardEvent } from "react";
import clsx from "clsx";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { Bot, MessageSquarePlus, Plus, Send, Sparkles } from "lucide-react";
import type {
  ChatProviderKey,
  MessageRecord,
  SessionArtifactRecord,
  SessionDetail,
  SessionScopeMode,
  SessionSummary
} from "@/lib/types";
import { normalizeMathMarkdown } from "./utils";

function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function messageSelectionFor(messageId: string) {
  if (typeof window === "undefined") {
    return null;
  }

  const selection = window.getSelection();
  if (!selection || selection.isCollapsed) {
    return null;
  }

  const text = selection.toString().trim();
  if (!text) {
    return null;
  }

  const range = selection.rangeCount ? selection.getRangeAt(0) : null;
  const container = document.querySelector(`[data-message-id="${messageId}"]`);
  if (!(container instanceof HTMLElement) || !range) {
    return null;
  }

  return container.contains(range.commonAncestorContainer) ? text : null;
}

export function ChatPanel({
  activeNodeTitle,
  activeNodePath,
  sessions,
  activeSession,
  provider,
  scopeMode,
  draft,
  busy,
  error,
  artifactBusyId,
  onSelectSession,
  onCreateSession,
  onProviderChange,
  onScopeModeChange,
  onDraftChange,
  onSend,
  onCreateArtifact,
  onPromoteArtifactToBlock,
  onPromoteArtifactToChildNode
}: {
  activeNodeTitle: string | null;
  activeNodePath: string | null;
  sessions: SessionSummary[];
  activeSession: SessionDetail | null;
  provider: ChatProviderKey;
  scopeMode: SessionScopeMode;
  draft: string;
  busy: boolean;
  error: string | null;
  artifactBusyId: string | null;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: () => void;
  onProviderChange: (value: ChatProviderKey) => void;
  onScopeModeChange: (value: SessionScopeMode) => void;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  onCreateArtifact: (message: MessageRecord, selectedText: string | null) => void;
  onPromoteArtifactToBlock: (artifact: SessionArtifactRecord) => void;
  onPromoteArtifactToChildNode: (artifact: SessionArtifactRecord) => void;
}) {
  const assistantMessages = useMemo(
    () => activeSession?.messages.filter((message) => message.role === "assistant") ?? [],
    [activeSession]
  );

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      onSend();
    }
  };

  if (!activeNodeTitle) {
    return (
      <div className="rounded-[24px] border border-dashed border-moss/30 bg-white/70 p-6 text-sm text-ink/65">
        Select a node to start a node-attached chat. Phase 2 sessions stay anchored to the active node so they can later grow into evidence, patches, and review workflows.
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <div className="rounded-[24px] border border-white bg-white/82 px-4 py-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-ink/58">
              <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold tracking-[0.16em] text-white">
                {activeNodePath ?? "-"}
              </span>
              <span>{sessions.length} session(s)</span>
              <span>{assistantMessages.length} assistant turn(s)</span>
            </div>
            <h3 className="mt-2 text-lg font-semibold text-ink">{activeNodeTitle}</h3>
            <p className="mt-1 text-sm text-ink/58">
              Start a chat from this node, let the model retrieve nearby tree and graph context, then spin useful passages out into artifacts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-full border border-moss/20 bg-white px-3 py-2 text-xs text-ink/58">
              <span className="uppercase tracking-[0.16em]">Provider</span>
              <select
                value={provider}
                onChange={(event) => onProviderChange(event.target.value as ChatProviderKey)}
                className="bg-transparent text-sm text-ink outline-none"
              >
                <option value="mock">Mock</option>
                <option value="ollama">Ollama</option>
                <option value="openai-compatible">OpenAI-Compatible</option>
              </select>
            </label>

            <label className="flex items-center gap-2 rounded-full border border-moss/20 bg-white px-3 py-2 text-xs text-ink/58">
              <span className="uppercase tracking-[0.16em]">Scope</span>
              <select
                value={scopeMode}
                onChange={(event) => onScopeModeChange(event.target.value as SessionScopeMode)}
                className="bg-transparent text-sm text-ink outline-none"
              >
                <option value="node">Node</option>
                <option value="node+graph">Node + Graph</option>
                <option value="project">Project</option>
              </select>
            </label>

            <button
              type="button"
              onClick={onCreateSession}
              className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
            >
              <MessageSquarePlus size={15} />
              New Chat
            </button>
          </div>
        </div>

        <div className="scrollbar-thin mt-4 flex gap-2 overflow-auto pb-1">
          {sessions.length ? (
            sessions.map((session) => (
              <button
                key={session.id}
                type="button"
                onClick={() => onSelectSession(session.id)}
                className={clsx(
                  "min-w-[220px] rounded-[20px] border px-3 py-3 text-left transition",
                  activeSession?.id === session.id
                    ? "border-pine bg-pine/10"
                    : "border-moss/20 bg-white hover:border-pine/40"
                )}
              >
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-ink/45">
                  <Sparkles size={13} />
                  {session.providerKey}
                </div>
                <p className="mt-2 text-sm font-semibold text-ink">{session.title}</p>
                <p className="mt-1 text-xs text-ink/55">{session.latestMessagePreview ?? "No messages yet."}</p>
                <p className="mt-2 text-[11px] text-ink/45">Updated {formatTimestamp(session.updatedAt)}</p>
              </button>
            ))
          ) : (
            <div className="rounded-[20px] border border-dashed border-moss/25 bg-paper/65 px-4 py-4 text-sm text-ink/58">
              No chat yet for this node. Create one and ThinkTree will keep it attached to this point in the tree.
            </div>
          )}
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-signal/20 bg-signal/10 px-4 py-3 text-sm text-signal">{error}</div>
      ) : null}

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.9fr)]">
        <div className="flex min-h-0 flex-col rounded-[24px] border border-white bg-white/82 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
          <div className="border-b border-moss/10 px-4 py-3">
            <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Timeline</p>
            <p className="mt-1 text-sm text-ink/58">
              Highlight any line, sentence, or formula in an assistant reply, then click <span className="font-medium text-pine">Create Artifact</span>.
            </p>
          </div>

          <div className="scrollbar-thin min-h-0 flex-1 space-y-4 overflow-auto px-4 py-4">
            {activeSession?.messages.length ? (
              activeSession.messages.map((message) => {
                const isAssistant = message.role === "assistant";
                return (
                  <div
                    key={message.id}
                    data-message-id={message.id}
                    className={clsx(
                      "rounded-[22px] border p-4",
                      isAssistant
                        ? "mr-8 border-white bg-paper/86 text-ink"
                        : "ml-8 border-ink/10 bg-ink text-white"
                    )}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs uppercase tracking-[0.16em]">
                      <div className="flex items-center gap-2">
                        {isAssistant ? <Bot size={14} /> : <Plus size={14} />}
                        <span>{message.role}</span>
                        {message.providerName ? <span className={clsx(isAssistant ? "text-pine/80" : "text-white/65")}>{message.providerName}</span> : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={clsx(isAssistant ? "text-ink/45" : "text-white/65")}>{formatTimestamp(message.createdAt)}</span>
                        {isAssistant ? (
                          <button
                            type="button"
                            onClick={() => onCreateArtifact(message, messageSelectionFor(message.id))}
                            className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-pine hover:border-pine"
                          >
                            <Plus size={12} />
                            Create Artifact
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {isAssistant ? (
                      <div className="markdown-preview rounded-[18px] border border-moss/16 bg-white/80 px-4 py-3">
                        <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                          {normalizeMathMarkdown(message.content)}
                        </ReactMarkdown>
                      </div>
                    ) : (
                      <div className="whitespace-pre-wrap text-sm leading-7 text-white/92">{message.content}</div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="rounded-[22px] border border-dashed border-moss/25 bg-paper/65 p-5 text-sm text-ink/58">
                This session is empty. Ask about the selected node, request a summary, or ask the model to trace connected graph context.
              </div>
            )}
          </div>

          <div className="border-t border-moss/10 px-4 py-4">
            <div className="rounded-[22px] border border-moss/18 bg-paper/72 p-3">
              <textarea
                value={draft}
                placeholder="Ask about this node, request a synthesis, or propose changes. Ctrl/Cmd + Enter sends."
                onChange={(event) => onDraftChange(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                className="min-h-[120px] w-full resize-none bg-transparent px-1 py-1 text-sm leading-7 text-ink outline-none"
              />
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-ink/45">The response uses node-aware retrieval today and is designed to grow into evidence-backed patching next.</p>
                <button
                  type="button"
                  onClick={onSend}
                  disabled={busy || !draft.trim()}
                  className={clsx(
                    "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
                    busy || !draft.trim()
                      ? "bg-ink/12 text-ink/35"
                      : "bg-ink text-white hover:brightness-105"
                  )}
                >
                  <Send size={15} />
                  {busy ? "Thinking..." : "Send"}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-col rounded-[24px] border border-white bg-white/82 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
          <div className="border-b border-moss/10 px-4 py-3">
            <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Artifacts</p>
            <p className="mt-1 text-sm text-ink/58">Artifacts are virtual notes extracted from assistant output. You can keep them lightweight or promote them back into the tree.</p>
          </div>

          <div className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-auto px-4 py-4">
            {activeSession?.artifacts.length ? (
              activeSession.artifacts.map((artifact) => (
                <div key={artifact.id} className="rounded-[20px] border border-moss/16 bg-paper/76 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-ink">{artifact.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-ink/45">
                        <span>{artifact.kind}</span>
                        <span>{artifact.status}</span>
                        <span>{formatTimestamp(artifact.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPromoteArtifactToBlock(artifact)}
                        disabled={artifactBusyId === artifact.id}
                        className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-1.5 text-xs text-pine hover:border-pine disabled:border-moss/15 disabled:text-ink/35"
                      >
                        <Plus size={12} />
                        To Block
                      </button>
                      <button
                        type="button"
                        onClick={() => onPromoteArtifactToChildNode(artifact)}
                        disabled={artifactBusyId === artifact.id}
                        className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-1.5 text-xs text-pine hover:border-pine disabled:border-moss/15 disabled:text-ink/35"
                      >
                        <MessageSquarePlus size={12} />
                        To Child Node
                      </button>
                    </div>
                  </div>

                  <div className="markdown-preview mt-3 rounded-[18px] border border-moss/16 bg-white/80 px-4 py-3 text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {normalizeMathMarkdown(artifact.content)}
                    </ReactMarkdown>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-[22px] border border-dashed border-moss/25 bg-paper/65 p-5 text-sm text-ink/58">
                No artifacts yet. Once the assistant says something worth keeping, highlight the exact span you want and create one.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}