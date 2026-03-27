import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildNodePathLookup } from "@/lib/node-paths";
import { serializeEvidenceList } from "@/lib/evidence-records";

function clampLimit(value: string | null, fallback = 20) {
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
  const query = searchParams.get("query")?.trim();
  const limit = clampLimit(searchParams.get("limit"));

  if (!projectId || !query) {
    return NextResponse.json({ message: "projectId and query are required" }, { status: 400 });
  }

  const evidences = await prisma.evidence.findMany({
    where: {
      projectId,
      OR: [
        { title: { contains: query } },
        { content: { contains: query } },
        { sourcePath: { contains: query } },
        { sourceUrl: { contains: query } },
        { originalFilename: { contains: query } }
      ]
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