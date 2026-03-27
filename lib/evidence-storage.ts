import { promises as fs } from "fs";
import path from "path";

const STORAGE_ROOT = ".thinktree-data";
const TEXT_EXTENSIONS = new Set([
  ".md",
  ".markdown",
  ".txt",
  ".json",
  ".jsonl",
  ".csv",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
  ".java",
  ".c",
  ".cc",
  ".cpp",
  ".h",
  ".hpp",
  ".html",
  ".css",
  ".scss",
  ".xml",
  ".yml",
  ".yaml",
  ".tex"
]);

function splitRelativePath(relativePath: string) {
  return relativePath.split(/[\\/]+/).filter(Boolean);
}

export function getStorageRootRelativePath() {
  return STORAGE_ROOT;
}

export function resolveStorageAbsolutePath(relativePath: string) {
  return path.join(process.cwd(), ...splitRelativePath(relativePath));
}

export function getProjectEvidenceRootRelativePath(projectId: string) {
  return path.posix.join(STORAGE_ROOT, "projects", projectId, "evidence");
}

export function getEvidenceManagedDirRelativePath(projectId: string, evidenceId: string) {
  return path.posix.join(getProjectEvidenceRootRelativePath(projectId), evidenceId);
}

export function sanitizeFilename(filename: string) {
  const trimmed = filename.trim();
  const safe = trimmed.replace(/[<>:"/\\|?*\x00-\x1F]/g, "-").replace(/\s+/g, " ").trim();
  return safe || "evidence-file";
}

export async function writeManagedEvidenceFile({
  projectId,
  evidenceId,
  originalFilename,
  bytes
}: {
  projectId: string;
  evidenceId: string;
  originalFilename: string;
  bytes: Uint8Array;
}) {
  const directoryRelativePath = getEvidenceManagedDirRelativePath(projectId, evidenceId);
  const directoryAbsolutePath = resolveStorageAbsolutePath(directoryRelativePath);
  const safeFilename = sanitizeFilename(originalFilename || `${evidenceId}.bin`);
  const managedRelativePath = path.posix.join(directoryRelativePath, safeFilename);
  const managedAbsolutePath = resolveStorageAbsolutePath(managedRelativePath);

  await fs.mkdir(directoryAbsolutePath, { recursive: true });
  await fs.writeFile(managedAbsolutePath, bytes);

  return {
    managedPath: managedRelativePath,
    originalFilename: safeFilename,
    fileSizeBytes: bytes.byteLength
  };
}

export async function statManagedEvidencePath(managedPath: string | null | undefined) {
  if (!managedPath) {
    return { exists: false, sizeBytes: null as number | null };
  }

  try {
    const stats = await fs.stat(resolveStorageAbsolutePath(managedPath));
    return {
      exists: stats.isFile(),
      sizeBytes: stats.isFile() ? Number(stats.size) : null
    };
  } catch {
    return {
      exists: false,
      sizeBytes: null
    };
  }
}

export async function removeManagedEvidenceArtifacts({
  projectId,
  evidenceId,
  managedPath
}: {
  projectId: string;
  evidenceId: string;
  managedPath: string | null | undefined;
}) {
  if (managedPath) {
    await fs.rm(resolveStorageAbsolutePath(managedPath), { force: true }).catch(() => undefined);
  }

  await fs.rm(resolveStorageAbsolutePath(getEvidenceManagedDirRelativePath(projectId, evidenceId)), {
    recursive: true,
    force: true
  }).catch(() => undefined);
}

export function buildEvidenceDownloadUrl(evidenceId: string) {
  return `/api/evidence/${evidenceId}/file`;
}

export function buildEvidenceContentUrl(evidenceId: string) {
  return `/api/evidence/${evidenceId}/content`;
}

export function isProbablyTextFile(mimeType: string | null | undefined, filename: string | null | undefined) {
  const normalizedMime = mimeType?.toLowerCase().trim() ?? "";
  if (
    normalizedMime.startsWith("text/") ||
    normalizedMime === "application/json" ||
    normalizedMime === "application/xml" ||
    normalizedMime === "application/javascript" ||
    normalizedMime === "image/svg+xml"
  ) {
    return true;
  }

  const extension = filename ? path.extname(filename).toLowerCase() : "";
  return extension ? TEXT_EXTENSIONS.has(extension) : false;
}

export function extractTextPreviewFromBytes(
  bytes: Uint8Array,
  mimeType: string | null | undefined,
  filename: string | null | undefined,
  maxChars = 120000
) {
  if (!isProbablyTextFile(mimeType, filename)) {
    return null;
  }

  const text = Buffer.from(bytes).toString("utf8").replace(/^\uFEFF/, "").replace(/\u0000/g, "");
  if (text.length <= maxChars) {
    return text;
  }

  return `${text.slice(0, maxChars - 3).trimEnd()}...`;
}

export async function readManagedEvidenceText({
  managedPath,
  mimeType,
  filename,
  maxChars = 200000
}: {
  managedPath: string;
  mimeType: string | null | undefined;
  filename: string | null | undefined;
  maxChars?: number;
}) {
  const absolutePath = resolveStorageAbsolutePath(managedPath);
  const stats = await statManagedEvidencePath(managedPath);

  if (!stats.exists) {
    return {
      ok: false as const,
      message: "Managed file is missing.",
      content: null,
      truncated: false
    };
  }

  const buffer = await fs.readFile(absolutePath);
  const extracted = extractTextPreviewFromBytes(buffer, mimeType, filename, maxChars);
  if (extracted === null) {
    return {
      ok: false as const,
      message: "Managed file is not text-readable.",
      content: null,
      truncated: false
    };
  }

  return {
    ok: true as const,
    message: null,
    content: extracted,
    truncated: extracted.length >= maxChars
  };
}