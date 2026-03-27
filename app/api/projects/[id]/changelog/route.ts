import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeChangeLogEntry } from "@/lib/change-log";

type RouteContext = {
  params: {
    id: string;
  };
};

function clampLimit(value: string | null, fallback = 50) {
  const parsed = Number(value ?? fallback);
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return Math.max(1, Math.min(parsed, 200));
}

export async function GET(request: Request, { params }: RouteContext) {
  const { searchParams } = new URL(request.url);
  const limit = clampLimit(searchParams.get("limit"));

  const project = await prisma.project.findUnique({
    where: { id: params.id },
    select: { id: true }
  });

  if (!project) {
    return NextResponse.json({ message: "Project not found" }, { status: 404 });
  }

  const entries = await prisma.changeLogEntry.findMany({
    where: { projectId: params.id },
    orderBy: [{ createdAt: "desc" }],
    take: limit
  });

  return NextResponse.json(entries.map(serializeChangeLogEntry));
}
