import { NextResponse } from "next/server";
import { buildSessionContext } from "@/lib/chat-context";
import { normalizeScopeMode } from "@/lib/session-records";

function clampOptionalLimit(value: string | null, fallback: number) {
  const parsed = Number(value ?? fallback);
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return Math.max(1, Math.min(parsed, 50));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  const primaryNodeId = searchParams.get("nodeId") ?? searchParams.get("primaryNodeId");
  const scopeMode = normalizeScopeMode(searchParams.get("scopeMode"));

  if (!projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  try {
    const context = await buildSessionContext(projectId, primaryNodeId, scopeMode, {
      descendantLimit: clampOptionalLimit(searchParams.get("descendantLimit"), 6),
      relatedLimit: clampOptionalLimit(searchParams.get("relatedLimit"), 8),
      evidenceLimit: clampOptionalLimit(searchParams.get("evidenceLimit"), 6),
      outlineLimit: clampOptionalLimit(searchParams.get("outlineLimit"), scopeMode === "project" ? 10 : 5)
    });

    return NextResponse.json(context);
  } catch (error) {
    if (error instanceof Error && error.message === "Project not found") {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }

    console.error("tooling/context GET failed", error);
    return NextResponse.json({ message: "Failed to build project context" }, { status: 500 });
  }
}