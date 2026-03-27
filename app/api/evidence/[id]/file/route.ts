export const runtime = "nodejs";

import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveStorageAbsolutePath, statManagedEvidencePath } from "@/lib/evidence-storage";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function GET(request: Request, { params }: RouteContext) {
  const evidence = await prisma.evidence.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      storageMode: true,
      managedPath: true,
      originalFilename: true,
      mimeType: true
    }
  });

  if (!evidence || evidence.storageMode !== "managed_file" || !evidence.managedPath) {
    return NextResponse.json({ message: "Managed file not found for this evidence." }, { status: 404 });
  }

  const status = await statManagedEvidencePath(evidence.managedPath);
  if (!status.exists) {
    return NextResponse.json({ message: "Managed file is missing." }, { status: 404 });
  }

  const absolutePath = resolveStorageAbsolutePath(evidence.managedPath);
  const bytes = await fs.readFile(absolutePath);
  const { searchParams } = new URL(request.url);
  const download = searchParams.get("download") === "1";
  const filename = evidence.originalFilename || path.basename(absolutePath);

  return new NextResponse(bytes, {
    headers: {
      "Content-Type": evidence.mimeType || "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename.replace(/"/g, "")}"`,
      "Cache-Control": "no-store"
    }
  });
}