import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildNodePathLookup } from "@/lib/node-paths";
import { appendChangeLog } from "@/lib/change-log";
import { inferEvidenceStorageMode, normalizeEvidenceKind, serializeEvidence } from "@/lib/evidence-records";
import { removeManagedEvidenceArtifacts } from "@/lib/evidence-storage";

type RouteContext = {
  params: {
    id: string;
  };
};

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

export async function GET(_: Request, { params }: RouteContext) {
  const evidence = await prisma.evidence.findUnique({
    where: { id: params.id },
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

  if (!evidence) {
    return NextResponse.json({ message: "Evidence not found" }, { status: 404 });
  }

  const pathLookup = await buildPathLookup(evidence.projectId);
  return NextResponse.json(await serializeEvidence(evidence, pathLookup));
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const body = (await request.json()) as {
    title?: string;
    kind?: string;
    content?: string;
    sourcePath?: string | null;
    sourceUrl?: string | null;
    mimeType?: string | null;
    metadata?: string | null;
    x?: number | null;
    y?: number | null;
  };

  const currentEvidence = await prisma.evidence.findUnique({
    where: { id: params.id }
  });

  if (!currentEvidence) {
    return NextResponse.json({ message: "Evidence not found" }, { status: 404 });
  }

  const nextSourcePath = body.sourcePath === undefined ? currentEvidence.sourcePath : body.sourcePath?.trim() || null;
  const nextSourceUrl = body.sourceUrl === undefined ? currentEvidence.sourceUrl : body.sourceUrl?.trim() || null;

  const evidence = await prisma.evidence.update({
    where: { id: params.id },
    data: {
      title: body.title?.trim() || currentEvidence.title,
      kind: body.kind ? normalizeEvidenceKind(body.kind) : currentEvidence.kind,
      storageMode: inferEvidenceStorageMode({
        currentMode: currentEvidence.storageMode,
        sourcePath: nextSourcePath,
        sourceUrl: nextSourceUrl,
        managedPath: currentEvidence.managedPath
      }),
      content: body.content === undefined ? currentEvidence.content : body.content,
      sourcePath: nextSourcePath,
      sourceUrl: nextSourceUrl,
      mimeType: body.mimeType === undefined ? currentEvidence.mimeType : body.mimeType?.trim() || null,
      metadata: body.metadata === undefined ? currentEvidence.metadata : body.metadata?.trim() || null,
      x: body.x === undefined ? currentEvidence.x : body.x,
      y: body.y === undefined ? currentEvidence.y : body.y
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
    projectId: evidence.projectId,
    actorType: "user",
    actionType: "update",
    entityType: "evidence",
    targetId: evidence.id,
    targetLabel: evidence.title,
    summary: `Updated evidence \"${evidence.title}\".`,
    beforeState: {
      title: currentEvidence.title,
      kind: currentEvidence.kind,
      storageMode: currentEvidence.storageMode,
      sourcePath: currentEvidence.sourcePath,
      sourceUrl: currentEvidence.sourceUrl,
      content: currentEvidence.content
    },
    afterState: {
      title: evidence.title,
      kind: evidence.kind,
      storageMode: evidence.storageMode,
      sourcePath: evidence.sourcePath,
      sourceUrl: evidence.sourceUrl,
      content: evidence.content
    }
  });

  const pathLookup = await buildPathLookup(evidence.projectId);
  return NextResponse.json(await serializeEvidence(evidence, pathLookup));
}

export async function DELETE(_: Request, { params }: RouteContext) {
  const evidence = await prisma.evidence.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      projectId: true,
      title: true,
      kind: true,
      storageMode: true,
      sourcePath: true,
      sourceUrl: true,
      managedPath: true
    }
  });

  if (!evidence) {
    return NextResponse.json({ message: "Evidence not found" }, { status: 404 });
  }

  await prisma.evidence.delete({
    where: { id: params.id }
  });

  await removeManagedEvidenceArtifacts({
    projectId: evidence.projectId,
    evidenceId: evidence.id,
    managedPath: evidence.managedPath
  });

  await appendChangeLog(prisma, {
    projectId: evidence.projectId,
    actorType: "user",
    actionType: "delete",
    entityType: "evidence",
    targetId: evidence.id,
    targetLabel: evidence.title,
    summary: `Deleted evidence \"${evidence.title}\".`,
    beforeState: {
      title: evidence.title,
      kind: evidence.kind,
      storageMode: evidence.storageMode,
      sourcePath: evidence.sourcePath,
      sourceUrl: evidence.sourceUrl
    }
  });

  return NextResponse.json({ ok: true });
}
