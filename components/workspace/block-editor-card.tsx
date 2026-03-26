import { useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { Save, Trash2 } from "lucide-react";
import type { BlockRecord } from "@/lib/types";
import { normalizeMathMarkdown } from "./utils";
import { ResizeHandle } from "./resize-handle";

export function BlockEditorCard({
  block,
  sourceRatio,
  onResizeStart,
  onSave,
  onDelete
}: {
  block: BlockRecord;
  sourceRatio: number;
  onResizeStart: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onSave: (blockId: string, original: string, content: string) => Promise<void>;
  onDelete: (blockId: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(block.content);
  const [status, setStatus] = useState<"idle" | "dirty" | "saving" | "saved">("idle");

  useEffect(() => {
    setDraft(block.content);
    setStatus("idle");
  }, [block.id, block.content]);

  const saveDraft = async () => {
    if (draft === block.content) {
      setStatus("saved");
      return;
    }

    setStatus("saving");
    try {
      await onSave(block.id, block.content, draft);
      setStatus("saved");
    } catch {
      setStatus("dirty");
    }
  };

  return (
    <div className="rounded-[24px] border border-white bg-white/82 p-4 shadow-[0_12px_28px_rgba(16,20,24,0.08)]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Block</p>
          <p className="text-sm text-ink/58">Source: {block.source}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void saveDraft()}
            className="inline-flex items-center gap-2 rounded-full border border-moss/25 bg-white px-3 py-2 text-xs font-medium text-pine hover:border-pine"
          >
            <Save size={14} />
            {status === "saving" ? "Saving..." : status === "saved" ? "Saved" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => void onDelete(block.id)}
            className="rounded-full p-2 text-ink/50 hover:bg-signal/10 hover:text-signal"
            aria-label="Delete block"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <div
        className="grid overflow-hidden rounded-[22px] border border-moss/18 bg-white/72"
        style={{ gridTemplateColumns: `${sourceRatio}fr 12px ${1 - sourceRatio}fr` }}
      >
        <div className="min-w-0 p-4">
          <p className="mb-2 text-xs uppercase tracking-[0.18em] text-ink/45">Source</p>
          <textarea
            value={draft}
            placeholder="Write markdown content for this node..."
            className="min-h-[360px] w-full resize-none rounded-2xl border border-moss/20 bg-paper px-4 py-3 text-sm leading-7 text-ink outline-none transition focus:border-pine"
            onChange={(event) => {
              setDraft(event.target.value);
              setStatus("dirty");
            }}
            onBlur={() => {
              void saveDraft();
            }}
          />
        </div>

        <ResizeHandle onMouseDown={onResizeStart} className="w-[12px] bg-paper/55" />

        <div className="min-w-0 border-l border-moss/12 p-4">
          <p className="mb-2 text-xs uppercase tracking-[0.18em] text-ink/45">Preview</p>
          <div className="markdown-preview min-h-[360px] rounded-2xl border border-moss/20 bg-white px-4 py-3">
            <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
              {normalizeMathMarkdown(draft.trim() ? draft : "_Nothing to preview yet._")}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    </div>
  );
}
