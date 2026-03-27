"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { RefreshCw } from "lucide-react";
import type { ChangeLogEntryRecord } from "@/lib/types";

function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function safeStringify(value: unknown) {
  return JSON.stringify(value, null, 2);
}

function toneForAction(actionType: string) {
  if (["delete", "reject", "detach"].includes(actionType)) {
    return "danger" as const;
  }
  if (["update", "move", "promote"].includes(actionType)) {
    return "warn" as const;
  }
  return "neutral" as const;
}

export function HistoryPanel({
  projectTitle,
  entries,
  busy,
  error,
  onRefresh
}: {
  projectTitle: string | null;
  entries: ChangeLogEntryRecord[];
  busy: boolean;
  error: string | null;
  onRefresh: () => void;
}) {
  const grouped = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric"
    });

    const sections = new Map<string, ChangeLogEntryRecord[]>();
    entries.forEach((entry) => {
      const key = formatter.format(new Date(entry.createdAt));
      const bucket = sections.get(key);
      if (bucket) {
        bucket.push(entry);
      } else {
        sections.set(key, [entry]);
      }
    });

    return Array.from(sections.entries());
  }, [entries]);

  return (
    <div className="flex min-h-0 flex-1 flex-col p-4">
      <div className="mb-4 rounded-[24px] border border-white bg-white/82 p-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Project History</p>
            <p className="mt-1 text-sm text-ink/58">
              {projectTitle ? `${projectTitle} audit trail` : "Audit trail"}. This records human edits, evidence actions, and patch decisions before full snapshot and branch support arrives.
            </p>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-sm text-pine hover:border-pine"
          >
            <RefreshCw size={15} className={clsx(busy && "animate-spin")} />
            Refresh
          </button>
        </div>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-auto pr-1">
        {error ? (
          <div className="mb-4 rounded-2xl border border-signal/20 bg-signal/10 px-4 py-3 text-sm text-signal">
            {error}
          </div>
        ) : null}

        {grouped.length ? (
          <div className="space-y-6">
            {grouped.map(([dayLabel, dayEntries]) => (
              <section key={dayLabel} className="space-y-3">
                <div className="sticky top-0 z-10 rounded-full bg-paper/90 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-ink/45 backdrop-blur">
                  {dayLabel}
                </div>

                {dayEntries.map((entry) => {
                  const tone = toneForAction(entry.actionType);
                  return (
                    <article
                      key={entry.id}
                      className="rounded-[22px] border border-white bg-white/82 p-4 shadow-[0_10px_24px_rgba(16,20,24,0.06)]"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-ink/45">
                        <span>{formatTimestamp(entry.createdAt)}</span>
                        <span>{entry.actorType}</span>
                        <span>{entry.entityType}</span>
                        <span
                          className={clsx(
                            "rounded-full px-2.5 py-1",
                            tone === "danger"
                              ? "bg-signal/12 text-signal"
                              : tone === "warn"
                                ? "bg-[#fff1da] text-[#8c6744]"
                                : "bg-pine/10 text-pine"
                          )}
                        >
                          {entry.actionType}
                        </span>
                        {entry.patchProposalId ? <span>patch-linked</span> : null}
                      </div>

                      <h3 className="mt-2 text-sm font-semibold text-ink">{entry.targetLabel ?? entry.summary}</h3>
                      <p className="mt-1 text-sm leading-6 text-ink/65">{entry.summary}</p>

                      {(entry.beforeState || entry.afterState) ? (
                        <div className="mt-3 grid gap-3 md:grid-cols-2">
                          <div className="rounded-2xl border border-moss/14 bg-paper/72 px-4 py-3">
                            <p className="text-[11px] uppercase tracking-[0.14em] text-ink/45">Before</p>
                            <pre className="mt-2 overflow-auto text-[12px] leading-6 text-ink/78">{entry.beforeState ? safeStringify(entry.beforeState) : "No prior state recorded."}</pre>
                          </div>
                          <div className="rounded-2xl border border-moss/14 bg-paper/72 px-4 py-3">
                            <p className="text-[11px] uppercase tracking-[0.14em] text-ink/45">After</p>
                            <pre className="mt-2 overflow-auto text-[12px] leading-6 text-ink/78">{entry.afterState ? safeStringify(entry.afterState) : "No resulting state recorded."}</pre>
                          </div>
                        </div>
                      ) : null}

                      {entry.metadata ? (
                        <details className="mt-3 rounded-2xl border border-moss/14 bg-paper/72 px-4 py-3">
                          <summary className="cursor-pointer text-xs uppercase tracking-[0.14em] text-ink/45">Metadata</summary>
                          <pre className="mt-3 overflow-auto text-[12px] leading-6 text-ink/78">{safeStringify(entry.metadata)}</pre>
                        </details>
                      ) : null}
                    </article>
                  );
                })}
              </section>
            ))}
          </div>
        ) : (
          <div className="rounded-[24px] border border-dashed border-moss/25 bg-white/72 p-6 text-sm text-ink/58">
            No history entries yet. Create, edit, import, or review a patch proposal and the audit trail will appear here.
          </div>
        )}
      </div>
    </div>
  );
}
