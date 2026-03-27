import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeArtifactKind, serializeArtifact } from "@/lib/session-records";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function POST(request: Request, { params }: RouteContext) {
  const body = (await request.json()) as {
    title?: string;
    content?: string;
    sourceMessageId?: string | null;
    kind?: string;
  };

  const content = body.content?.trim();
  if (!content) {
    return NextResponse.json({ message: "content is required" }, { status: 400 });
  }

  const session = await prisma.session.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      primaryNodeId: true
    }
  });

  if (!session) {
    return NextResponse.json({ message: "Session not found" }, { status: 404 });
  }

  if (body.sourceMessageId) {
    const sourceMessage = await prisma.message.findUnique({
      where: { id: body.sourceMessageId },
      select: { id: true, sessionId: true }
    });

    if (!sourceMessage || sourceMessage.sessionId !== session.id) {
      return NextResponse.json({ message: "sourceMessageId must belong to the selected session." }, { status: 400 });
    }
  }

  const artifact = await prisma.sessionArtifact.create({
    data: {
      sessionId: session.id,
      nodeId: session.primaryNodeId,
      sourceMessageId: body.sourceMessageId ?? null,
      title: body.title?.trim() || "New Artifact",
      content,
      kind: normalizeArtifactKind(body.kind),
      status: "virtual"
    }
  });

  return NextResponse.json(serializeArtifact(artifact), { status: 201 });
}