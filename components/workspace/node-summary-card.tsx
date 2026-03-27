import { useEffect, useState } from "react";
import { Save } from "lucide-react";

export function NodeSummaryCard({
  summary,
  onSave
}: {
  summary: string | null;
  onSave: (summary: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(summary ?? "");
  const [status, setStatus] = useState<"idle" | "dirty" | "saving" | "saved">("idle");

  useEffect(() => {
    setDraft(summary ?? "");
    setStatus("idle");
  }, [summary]);

  const saveDraft = async () => {
    if ((summary ?? "") === draft) {
      setStatus("saved");
      return;
    }

    setStatus("saving");
    try {
      await onSave(draft);
      setStatus("saved");
    } catch {
      setStatus("dirty");
    }
  };

  return (
    <div className="rounded-[24px] border border-white bg-white/82 p-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Node Purpose</p>
          <p className="text-sm text-ink/58">
            Describe what this node and its child subtree are responsible for before the detailed blocks begin.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void saveDraft()}
          className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-xs font-medium text-pine hover:border-pine"
        >
          <Save size={14} />
          {status === "saving" ? "Saving..." : status === "saved" ? "Saved" : "Save"}
        </button>
      </div>

      <textarea
        value={draft}
        placeholder="Summarize the purpose of this node, what its descendants cover, and how it should be interpreted by future readers or agents..."
        className="min-h-[150px] w-full resize-y rounded-2xl border border-moss/20 bg-paper px-4 py-3 text-sm leading-7 text-ink outline-none transition focus:border-pine"
        onChange={(event) => {
          setDraft(event.target.value);
          setStatus("dirty");
        }}
        onBlur={() => {
          void saveDraft();
        }}
      />
    </div>
  );
}
