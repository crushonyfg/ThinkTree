import type { TreeNode } from "@/lib/types";

export function findNodeById(nodes: TreeNode[], id: string): TreeNode | null {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }

    const childMatch = findNodeById(node.children, id);
    if (childMatch) {
      return childMatch;
    }
  }

  return null;
}

export function collectDescendantIds(node: TreeNode): Set<string> {
  const ids = new Set<string>();

  const walk = (current: TreeNode) => {
    ids.add(current.id);
    for (const child of current.children) {
      walk(child);
    }
  };

  walk(node);
  return ids;
}
