import clsx from "clsx";
import { ChevronDown, ChevronRight, FileText, Folder, FolderOpen } from "lucide-react";
import type { TreeNode } from "@/lib/types";

export function OutlineTree({
  nodes,
  activeNodeId,
  collapsedIds,
  onToggleCollapse,
  onSelect
}: {
  nodes: TreeNode[];
  activeNodeId: string | null;
  collapsedIds: Set<string>;
  onToggleCollapse: (nodeId: string) => void;
  onSelect: (nodeId: string) => void;
}) {
  return (
    <div className="space-y-1">
      {nodes.map((node, index) => (
        <OutlineRow
          key={node.id}
          node={node}
          path={`${index + 1}`}
          depth={0}
          activeNodeId={activeNodeId}
          collapsedIds={collapsedIds}
          onToggleCollapse={onToggleCollapse}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

function OutlineRow({
  node,
  path,
  depth,
  activeNodeId,
  collapsedIds,
  onToggleCollapse,
  onSelect
}: {
  node: TreeNode;
  path: string;
  depth: number;
  activeNodeId: string | null;
  collapsedIds: Set<string>;
  onToggleCollapse: (nodeId: string) => void;
  onSelect: (nodeId: string) => void;
}) {
  const hasChildren = node.children.length > 0;
  const collapsed = collapsedIds.has(node.id);
  const selected = activeNodeId === node.id;

  return (
    <div className="space-y-1">
      <div
        className={clsx(
          "flex items-center gap-2 rounded-2xl border px-2 py-2 transition",
          selected
            ? "border-pine bg-pine/10"
            : "border-transparent bg-white/72 hover:border-moss/25 hover:bg-white"
        )}
        style={{ paddingLeft: depth * 16 + 8 }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggleCollapse(node.id);
            }}
            className="rounded-full p-1 text-ink/55 hover:bg-moss/10 hover:text-pine"
            aria-label={collapsed ? "Expand node" : "Collapse node"}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
          </button>
        ) : (
          <span className="flex w-[26px] justify-center text-ink/25">
            <FileText size={14} />
          </span>
        )}

        <button type="button" onClick={() => onSelect(node.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {hasChildren ? (
            collapsed ? <Folder size={15} className="shrink-0 text-pine" /> : <FolderOpen size={15} className="shrink-0 text-pine" />
          ) : (
            <FileText size={15} className="shrink-0 text-ink/55" />
          )}
          <span className="shrink-0 rounded-full bg-ink/6 px-2 py-0.5 text-[11px] font-semibold tracking-[0.14em] text-ink/55">
            {path}
          </span>
          <span className="min-w-0 truncate text-sm font-medium text-ink">{node.title}</span>
          <span className="shrink-0 text-xs text-ink/45">{node.blocks.length}</span>
        </button>
      </div>

      {hasChildren && !collapsed ? (
        <div className="space-y-1">
          {node.children.map((child, index) => (
            <OutlineRow
              key={child.id}
              node={child}
              path={`${path}.${index + 1}`}
              depth={depth + 1}
              activeNodeId={activeNodeId}
              collapsedIds={collapsedIds}
              onToggleCollapse={onToggleCollapse}
              onSelect={onSelect}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
