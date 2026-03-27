import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildNodePathLookup } from "@/lib/node-paths";
import type { ToolNodeSearchResult } from "@/lib/types";

function clampLimit(value: string | null, fallback = 20) {
  const parsed = Number(value ?? fallback);
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return Math.max(1, Math.min(parsed, 100));
}

function clipText(value: string, max = 240) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "No content yet.";
  }
  if (normalized.length <= max) {
    return normalized;
  }
  return `${normalized.slice(0, max - 3).trimEnd()}...`;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  const query = searchParams.get("query")?.trim();
  const limit = clampLimit(searchParams.get("limit"));

  if (!projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  if (!query) {
    return NextResponse.json({ message: "query is required" }, { status: 400 });
  }

  const [pathNodes, matchingNodes] = await Promise.all([
    prisma.node.findMany({
      where: { projectId },
      select: {
        id: true,
        parentId: true,
        order: true,
        title: true
      }
    }),
    prisma.node.findMany({
      where: {
        projectId,
        OR: [
          { title: { contains: query } },
          { summary: { contains: query } },
          { blocks: { some: { content: { contains: query } } } }
        ]
      },
      include: {
        blocks: {
          orderBy: { createdAt: "asc" }
        }
      },
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      take: limit
    })
  ]);

  const pathLookup = buildNodePathLookup(pathNodes);
  const loweredQuery = query.toLowerCase();

  const results = matchingNodes.map((node) => {
    const titleMatch = node.title.toLowerCase().includes(loweredQuery);
    const summaryMatch = (node.summary ?? "").toLowerCase().includes(loweredQuery);
    const matchingBlock = node.blocks.find((block) => block.content.toLowerCase().includes(loweredQuery));
    const hitCount = Number(titleMatch) + Number(summaryMatch) + Number(Boolean(matchingBlock));
    const matchIn: ToolNodeSearchResult["matchIn"] = hitCount > 1
      ? "multiple"
      : titleMatch
        ? "title"
        : summaryMatch
          ? "summary"
          : "block";

    return {
      nodeId: node.id,
      title: node.title,
      path: pathLookup.get(node.id) ?? node.title,
      summary: node.summary,
      excerpt: clipText(matchingBlock?.content ?? node.summary ?? node.blocks.map((block) => block.content).join("\n\n")),
      matchIn
    } satisfies ToolNodeSearchResult;
  });

  return NextResponse.json(results);
}
