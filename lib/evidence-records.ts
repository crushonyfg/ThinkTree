import type { Evidence, NodeEvidenceLink } from "@prisma/client";
import {
  buildEvidenceContentUrl,
  buildEvidenceDownloadUrl,
  statManagedEvidencePath
} from "@/lib/evidence-storage";
import type {
  EvidenceKind,
  EvidenceLinkRecord,
  EvidenceLinkRole,
  EvidenceRecord,
  EvidenceStorageMode
} from "@/lib/types";

export function normalizeEvidenceKind(value: string | null | undefined): EvidenceKind {
  if (value === "file_ref" || value === "path_ref" || value === "chat_excerpt" || value === "external_link") {
    return value;
  }
  return "imported_material";
}

export function normalizeEvidenceLinkRole(value: string | null | undefined): EvidenceLinkRole {
  if (value === "context" || value === "reference" || value === "derived") {
    return value;
  }
  return "supports";
}

export function normalizeEvidenceStorageMode(value: string | null | undefined): EvidenceStorageMode {
  if (value === "managed_file" || value === "linked_file" || value === "external_link") {
    return value;
  }
  return "inline";
}

export function inferEvidenceStorageMode({
  currentMode,
  sourcePath,
  sourceUrl,
  managedPath
}: {
  currentMode?: string | null;
  sourcePath?: string | null;
  sourceUrl?: string | null;
  managedPath?: string | null;
}) {
  if (currentMode === "managed_file" || managedPath) {
    return "managed_file" as const;
  }
  if (sourceUrl?.trim()) {
    return "external_link" as const;
  }
  if (sourcePath?.trim()) {
    return "linked_file" as const;
  }
  return "inline" as const;
}

export function serializeEvidenceLink(
  link: NodeEvidenceLink & {
    node?: {
      id: string;
      title: string;
    } | null;
  },
  pathLookup?: Map<string, string>
): EvidenceLinkRecord {
  return {
    id: link.id,
    nodeId: link.nodeId,
    evidenceId: link.evidenceId,
    role: normalizeEvidenceLinkRole(link.role),
    note: link.note,
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt.toISOString(),
    nodeTitle: link.node?.title ?? null,
    nodePath: pathLookup?.get(link.nodeId) ?? null
  };
}

function serializeEvidenceBase(
  evidence: Evidence & {
    links?: Array<
      NodeEvidenceLink & {
        node?: {
          id: string;
          title: string;
        } | null;
      }
    >;
  },
  pathLookup?: Map<string, string>
): EvidenceRecord {
  const links = evidence.links?.map((link) => serializeEvidenceLink(link, pathLookup)) ?? [];
  const storageMode = normalizeEvidenceStorageMode(evidence.storageMode);

  return {
    id: evidence.id,
    projectId: evidence.projectId,
    title: evidence.title,
    kind: normalizeEvidenceKind(evidence.kind),
    storageMode,
    content: evidence.content,
    sourcePath: evidence.sourcePath,
    sourceUrl: evidence.sourceUrl,
    mimeType: evidence.mimeType,
    metadata: evidence.metadata,
    x: evidence.x,
    y: evidence.y,
    managedPath: evidence.managedPath,
    originalFilename: evidence.originalFilename,
    fileSizeBytes: evidence.fileSizeBytes,
    fileExists: storageMode === "managed_file" ? false : null,
    downloadUrl: storageMode === "managed_file" ? buildEvidenceDownloadUrl(evidence.id) : null,
    contentUrl: buildEvidenceContentUrl(evidence.id),
    createdAt: evidence.createdAt.toISOString(),
    updatedAt: evidence.updatedAt.toISOString(),
    linkedNodeCount: links.length,
    links
  };
}

export async function serializeEvidence(
  evidence: Evidence & {
    links?: Array<
      NodeEvidenceLink & {
        node?: {
          id: string;
          title: string;
        } | null;
      }
    >;
  },
  pathLookup?: Map<string, string>
): Promise<EvidenceRecord> {
  const base = serializeEvidenceBase(evidence, pathLookup);
  if (base.storageMode !== "managed_file") {
    return base;
  }

  const status = await statManagedEvidencePath(base.managedPath);
  return {
    ...base,
    fileExists: status.exists,
    fileSizeBytes: base.fileSizeBytes ?? status.sizeBytes
  };
}

export async function serializeEvidenceList(
  evidences: Array<
    Evidence & {
      links?: Array<
        NodeEvidenceLink & {
          node?: {
            id: string;
            title: string;
          } | null;
        }
      >;
    }
  >,
  pathLookup?: Map<string, string>
) {
  return Promise.all(evidences.map((evidence) => serializeEvidence(evidence, pathLookup)));
}