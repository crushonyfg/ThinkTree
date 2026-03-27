import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildNodePathLookup } from "@/lib/node-paths";
import { appendChangeLog } from "@/lib/change-log";
import {
  inferEvidenceStorageMode,
  normalizeEvidenceKind,
  normalizeEvidenceLinkRole,
  serializeEvidence,
  serializeEvidenceList
} from "@/lib/evidence-records";

function clampLimit(value: string | null, fallback = 40) {
  const parsed = Number(value ?? fallback);
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return Math.max(1, Math.min(parsed, 100));
}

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

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  const nodeId = searchParams.get("nodeId");
  const kind = searchParams.get("kind");
  const query = searchParams.get("query")?.trim();
  const limit = clampLimit(searchParams.get("limit"));

  if (!projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  const evidences = await prisma.evidence.findMany({
    where: {
      projectId,
      ...(kind ? { kind } : {}),
      ...(nodeId ? { links: { some: { nodeId } } } : {}),
      ...(query
        ? {
            OR: [
              { title: { contains: query } },
              { content: { contains: query } },
              { sourcePath: { contains: query } },
              { sourceUrl: { contains: query } },
              { originalFilename: { contains: query } }
            ]
          }
        : {})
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
    },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    take: limit
  });

  const pathLookup = evidences.length ? await buildPathLookup(projectId) : undefined;
  return NextResponse.json(await serializeEvidenceList(evidences, pathLookup));
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    projectId?: string;
    title?: string;
    kind?: string;
    content?: string;
    sourcePath?: string | null;
    sourceUrl?: string | null;
    mimeType?: string | null;
    metadata?: string | null;
    x?: number | null;
    y?: number | null;
    nodeLinks?: Array<{
      nodeId: string;
      role?: string;
      note?: string | null;
    }>;
  };

  if (!body.projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  const nodeLinks = Array.isArray(body.nodeLinks) ? body.nodeLinks : [];
  if (nodeLinks.length) {
    const nodes = await prisma.node.findMany({
      where: {
        id: { in: nodeLinks.map((link) => link.nodeId) }
      },
      select: {
        id: true,
        projectId: true
      }
    });

    if (nodes.length !== nodeLinks.length || nodes.some((node) => node.projectId !== body.projectId)) {
      return NextResponse.json({ message: "All node links must belong to the selected project." }, { status: 400 });
    }
  }

  const created = await prisma.evidence.create({
    data: {
      projectId: body.projectId,
      title: body.title?.trim() || "New Evidence",
      kind: normalizeEvidenceKind(body.kind),
      storageMode: inferEvidenceStorageMode({
        sourcePath: body.sourcePath,
        sourceUrl: body.sourceUrl
      }),
      content: body.content ?? "",
      sourcePath: body.sourcePath?.trim() || null,
      sourceUrl: body.sourceUrl?.trim() || null,
      mimeType: body.mimeType?.trim() || null,
      metadata: body.metadata?.trim() || null,
      x: typeof body.x === "number" ? body.x : null,
      y: typeof body.y === "number" ? body.y : null,
      links: nodeLinks.length
        ? {
            create: nodeLinks.map((link) => ({
              nodeId: link.nodeId,
              role: normalizeEvidenceLinkRole(link.role),
              note: link.note?.trim() || null
            }))
          }
        : undefined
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
    projectId: created.projectId,
    actorType: "user",
    actionType: "create",
    entityType: "evidence",
    targetId: created.id,
    targetLabel: created.title,
    summary: `Created evidence \"${created.title}\".`,
    afterState: {
      title: created.title,
      kind: created.kind,
      storageMode: created.storageMode,
      linkedNodeCount: created.links.length
    }
  });

  const pathLookup = await buildPathLookup(created.projectId);
  return NextResponse.json(await serializeEvidence(created, pathLookup), { status: 201 });
}
