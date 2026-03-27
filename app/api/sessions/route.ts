import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildDefaultSessionTitle, normalizeProviderKey, normalizeScopeMode, serializeSessionSummary } from "@/lib/session-records";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  const nodeId = searchParams.get("nodeId");

  if (!projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  const sessions = await prisma.session.findMany({
    where: {
      projectId,
      ...(nodeId ? { primaryNodeId: nodeId } : {})
    },
    include: {
      _count: {
        select: {
          messages: true,
          artifacts: true
        }
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1
      }
    },
    orderBy: [{ updatedAt: "desc" }]
  });

  return NextResponse.json(sessions.map(serializeSessionSummary));
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    projectId?: string;
    primaryNodeId?: string | null;
    title?: string;
    providerKey?: string;
    scopeMode?: string;
  };

  if (!body.projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  let nodeTitle: string | null = null;
  if (body.primaryNodeId) {
    const node = await prisma.node.findUnique({
      where: { id: body.primaryNodeId },
      select: { id: true, projectId: true, title: true }
    });

    if (!node || node.projectId !== body.projectId) {
      return NextResponse.json({ message: "primaryNodeId must belong to the selected project." }, { status: 400 });
    }

    nodeTitle = node.title;
  }

  const existingCount = await prisma.session.count({
    where: {
      projectId: body.projectId,
      primaryNodeId: body.primaryNodeId ?? null
    }
  });

  const session = await prisma.session.create({
    data: {
      projectId: body.projectId,
      primaryNodeId: body.primaryNodeId ?? null,
      title: body.title?.trim() || buildDefaultSessionTitle(nodeTitle, existingCount),
      providerKey: normalizeProviderKey(body.providerKey),
      scopeMode: normalizeScopeMode(body.scopeMode),
      status: "active"
    },
    include: {
      _count: {
        select: {
          messages: true,
          artifacts: true
        }
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1
      }
    }
  });

  return NextResponse.json(serializeSessionSummary(session), { status: 201 });
}