import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeArtifactKind, normalizeArtifactStatus, serializeArtifact } from "@/lib/session-records";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const body = (await request.json()) as {
    title?: string;
    kind?: string;
    status?: string;
  };

  const currentArtifact = await prisma.sessionArtifact.findUnique({
    where: { id: params.id }
  });

  if (!currentArtifact) {
    return NextResponse.json({ message: "Session artifact not found" }, { status: 404 });
  }

  const artifact = await prisma.sessionArtifact.update({
    where: { id: params.id },
    data: {
      title: body.title?.trim() || currentArtifact.title,
      kind: body.kind ? normalizeArtifactKind(body.kind) : currentArtifact.kind,
      status: body.status ? normalizeArtifactStatus(body.status) : currentArtifact.status
    }
  });

  return NextResponse.json(serializeArtifact(artifact));
}