import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildNodePathLookup } from "@/lib/node-paths";
import { normalizeEvidenceLinkRole, serializeEvidence } from "@/lib/evidence-records";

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

export async function POST(request: Request, { params }: RouteContext) {
  const body = (await request.json()) as {
    nodeId?: string;
    role?: string;
    note?: string | null;
  };

  if (!body.nodeId) {
    return NextResponse.json({ message: "nodeId is required" }, { status: 400 });
  }

  const evidence = await prisma.evidence.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      projectId: true
    }
  });

  if (!evidence) {
    return NextResponse.json({ message: "Evidence not found" }, { status: 404 });
  }

  const node = await prisma.node.findUnique({
    where: { id: body.nodeId },
    select: {
      id: true,
      projectId: true
    }
  });

  if (!node || node.projectId !== evidence.projectId) {
    return NextResponse.json({ message: "nodeId must belong to the same project as the evidence." }, { status: 400 });
  }

  try {
    await prisma.nodeEvidenceLink.create({
      data: {
        nodeId: body.nodeId,
        evidenceId: evidence.id,
        role: normalizeEvidenceLinkRole(body.role),
        note: body.note?.trim() || null
      }
    });
  } catch {
    return NextResponse.json({ message: "This evidence link already exists." }, { status: 409 });
  }

  const updatedEvidence = await prisma.evidence.findUnique({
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

  if (!updatedEvidence) {
    return NextResponse.json({ message: "Evidence not found after update" }, { status: 404 });
  }

  const pathLookup = await buildPathLookup(evidence.projectId);
  return NextResponse.json(serializeEvidence(updatedEvidence, pathLookup));
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const body = (await request.json().catch(() => ({}))) as {
    nodeId?: string;
    role?: string;
  };

  if (!body.nodeId) {
    return NextResponse.json({ message: "nodeId is required" }, { status: 400 });
  }

  const evidence = await prisma.evidence.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      projectId: true
    }
  });

  if (!evidence) {
    return NextResponse.json({ message: "Evidence not found" }, { status: 404 });
  }

  await prisma.nodeEvidenceLink.deleteMany({
    where: {
      evidenceId: evidence.id,
      nodeId: body.nodeId,
      ...(body.role ? { role: normalizeEvidenceLinkRole(body.role) } : {})
    }
  });

  const updatedEvidence = await prisma.evidence.findUnique({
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

  if (!updatedEvidence) {
    return NextResponse.json({ message: "Evidence not found after update" }, { status: 404 });
  }

  const pathLookup = await buildPathLookup(evidence.projectId);
  return NextResponse.json(serializeEvidence(updatedEvidence, pathLookup));
}