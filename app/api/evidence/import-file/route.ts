export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildNodePathLookup } from "@/lib/node-paths";
import { appendChangeLog } from "@/lib/change-log";
import { normalizeEvidenceLinkRole, serializeEvidence } from "@/lib/evidence-records";
import { extractTextPreviewFromBytes, writeManagedEvidenceFile } from "@/lib/evidence-storage";

async function buildPathLookup(projectId: string) {
  const nodes = await prisma.node.findMany({
    where: { projectId },
    select: {
      id: true,
      parentId: true,
      order: true,
      title: true
    }
  });
  return buildNodePathLookup(nodes);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const projectId = String(formData.get("projectId") ?? "").trim();
  const nodeId = String(formData.get("nodeId") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const role = String(formData.get("role") ?? "supports").trim();
  const note = String(formData.get("note") ?? "").trim();
  const file = formData.get("file");

  if (!projectId || !nodeId) {
    return NextResponse.json({ message: "projectId and nodeId are required" }, { status: 400 });
  }

  if (!(file instanceof File)) {
    return NextResponse.json({ message: "file is required" }, { status: 400 });
  }

  const node = await prisma.node.findUnique({
    where: { id: nodeId },
    select: {
      id: true,
      projectId: true,
      title: true
    }
  });

  if (!node || node.projectId !== projectId) {
    return NextResponse.json({ message: "nodeId must belong to the selected project." }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const createdEvidence = await prisma.evidence.create({
    data: {
      projectId,
      title: title || file.name || "Imported File",
      kind: "file_ref",
      storageMode: "managed_file",
      content: "",
      mimeType: file.type?.trim() || null,
      originalFilename: file.name?.trim() || null,
      fileSizeBytes: bytes.byteLength,
      links: {
        create: {
          nodeId,
          role: normalizeEvidenceLinkRole(role),
          note: note || null
        }
      }
    },
    include: {
      links: {
        include: {
          node: {
            select: {
              id: true,
              title: true
            }
          }
        },
        orderBy: [{ createdAt: "asc" }]
      }
    }
  });

  try {
    const written = await writeManagedEvidenceFile({
      projectId,
      evidenceId: createdEvidence.id,
      originalFilename: file.name || `${createdEvidence.id}.bin`,
      bytes
    });

    const extractedText = extractTextPreviewFromBytes(bytes, file.type, file.name, 120000);
    const updatedEvidence = await prisma.evidence.update({
      where: { id: createdEvidence.id },
      data: {
        managedPath: written.managedPath,
        originalFilename: written.originalFilename,
        fileSizeBytes: written.fileSizeBytes,
        content:
          extractedText ??
          `Managed file stored for this evidence. Original filename: ${written.originalFilename}. Open or download the file to inspect the original content.`
      },
      include: {
        links: {
          include: {
            node: {
              select: {
                id: true,
                title: true
              }
            }
          },
          orderBy: [{ createdAt: "asc" }]
        }
      }
    });

    await appendChangeLog(prisma, {
      projectId,
      actorType: "user",
      actionType: "import",
      entityType: "evidence",
      targetId: updatedEvidence.id,
      targetLabel: updatedEvidence.title,
      summary: `Imported managed evidence file \"${updatedEvidence.title}\" into project storage.`,
      afterState: {
        kind: updatedEvidence.kind,
        storageMode: updatedEvidence.storageMode,
        managedPath: updatedEvidence.managedPath,
        originalFilename: updatedEvidence.originalFilename,
        linkedNodeId: nodeId
      }
    });

    const pathLookup = await buildPathLookup(projectId);
    return NextResponse.json(await serializeEvidence(updatedEvidence, pathLookup), { status: 201 });
  } catch (error) {
    await prisma.evidence.delete({ where: { id: createdEvidence.id } }).catch(() => undefined);
    console.error("evidence/import-file POST failed", error);
    return NextResponse.json({ message: "Failed to import managed evidence file" }, { status: 500 });
  }
}
