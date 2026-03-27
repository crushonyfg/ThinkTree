import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildNodePathLookup } from "@/lib/node-paths";
import { normalizeEvidenceKind, serializeEvidence } from "@/lib/evidence-records";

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
  return NextResponse.json(serializeEvidence(evidence, pathLookup));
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
  };

  const currentEvidence = await prisma.evidence.findUnique({
    where: { id: params.id }
  });

  if (!currentEvidence) {
    return NextResponse.json({ message: "Evidence not found" }, { status: 404 });
  }

  const evidence = await prisma.evidence.update({
    where: { id: params.id },
    data: {
      title: body.title?.trim() || currentEvidence.title,
      kind: body.kind ? normalizeEvidenceKind(body.kind) : currentEvidence.kind,
      content: body.content === undefined ? currentEvidence.content : body.content,
      sourcePath: body.sourcePath === undefined ? currentEvidence.sourcePath : body.sourcePath?.trim() || null,
      sourceUrl: body.sourceUrl === undefined ? currentEvidence.sourceUrl : body.sourceUrl?.trim() || null,
      mimeType: body.mimeType === undefined ? currentEvidence.mimeType : body.mimeType?.trim() || null,
      metadata: body.metadata === undefined ? currentEvidence.metadata : body.metadata?.trim() || null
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

  const pathLookup = await buildPathLookup(evidence.projectId);
  return NextResponse.json(serializeEvidence(evidence, pathLookup));
}

export async function DELETE(_: Request, { params }: RouteContext) {
  const evidence = await prisma.evidence.findUnique({
    where: { id: params.id },
    select: {
      id: true
    }
  });

  if (!evidence) {
    return NextResponse.json({ message: "Evidence not found" }, { status: 404 });
  }

  await prisma.evidence.delete({
    where: { id: params.id }
  });

  return NextResponse.json({ ok: true });
}