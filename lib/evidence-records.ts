import type { Evidence, NodeEvidenceLink } from "@prisma/client";
import type { EvidenceKind, EvidenceLinkRecord, EvidenceLinkRole, EvidenceRecord } from "@/lib/types";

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

export function serializeEvidence(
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

  return {
    id: evidence.id,
    projectId: evidence.projectId,
    title: evidence.title,
    kind: normalizeEvidenceKind(evidence.kind),
    content: evidence.content,
    sourcePath: evidence.sourcePath,
    sourceUrl: evidence.sourceUrl,
    mimeType: evidence.mimeType,
    metadata: evidence.metadata,
    createdAt: evidence.createdAt.toISOString(),
    updatedAt: evidence.updatedAt.toISOString(),
    linkedNodeCount: links.length,
    links
  };
}