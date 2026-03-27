export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { readManagedEvidenceText } from "@/lib/evidence-storage";

type RouteContext = {
  params: {
    id: string;
  };
};

function clampChars(value: string | null, fallback = 120000) {
  const parsed = Number(value ?? fallback);
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return Math.max(200, Math.min(parsed, 500000));
}

export async function GET(request: Request, { params }: RouteContext) {
  const evidence = await prisma.evidence.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      title: true,
      storageMode: true,
      content: true,
      mimeType: true,
      managedPath: true,
      originalFilename: true,
      updatedAt: true
    }
  });

  if (!evidence) {
    return NextResponse.json({ message: "Evidence not found" }, { status: 404 });
  }

  if (evidence.storageMode !== "managed_file" || !evidence.managedPath) {
    return NextResponse.json({
      evidenceId: evidence.id,
      title: evidence.title,
      source: evidence.storageMode,
      mimeType: evidence.mimeType,
      content: evidence.content,
      truncated: false,
      updatedAt: evidence.updatedAt.toISOString()
    });
  }

  const { searchParams } = new URL(request.url);
  const result = await readManagedEvidenceText({
    managedPath: evidence.managedPath,
    mimeType: evidence.mimeType,
    filename: evidence.originalFilename,
    maxChars: clampChars(searchParams.get("maxChars"))
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        message: result.message,
        evidenceId: evidence.id,
        title: evidence.title,
        source: evidence.storageMode,
        mimeType: evidence.mimeType,
        originalFilename: evidence.originalFilename
      },
      { status: result.message === "Managed file is missing." ? 404 : 415 }
    );
  }

  return NextResponse.json({
    evidenceId: evidence.id,
    title: evidence.title,
    source: evidence.storageMode,
    mimeType: evidence.mimeType,
    originalFilename: evidence.originalFilename,
    content: result.content,
    truncated: result.truncated,
    updatedAt: evidence.updatedAt.toISOString()
  });
}