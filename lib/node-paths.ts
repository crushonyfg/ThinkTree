type FlatPathNode = {
  id: string;
  parentId: string | null;
  order: number;
  title: string;
};

export function buildNodePathLookup(nodes: FlatPathNode[]) {
  const childrenByParent = new Map<string | null, FlatPathNode[]>();
  const knownIds = new Set(nodes.map((node) => node.id));

  for (const node of nodes) {
    const parentKey = node.parentId && knownIds.has(node.parentId) ? node.parentId : null;
    const bucket = childrenByParent.get(parentKey) ?? [];
    bucket.push(node);
    childrenByParent.set(parentKey, bucket);
  }

  for (const bucket of childrenByParent.values()) {
    bucket.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  }

  const pathLookup = new Map<string, string>();

  const visit = (parentId: string | null, parentPath = "") => {
    const children = childrenByParent.get(parentId) ?? [];
    children.forEach((child, index) => {
      const path = parentPath ? `${parentPath}.${index + 1}` : `${index + 1}`;
      pathLookup.set(child.id, path);
      visit(child.id, path);
    });
  };

  visit(null);
  return pathLookup;
}