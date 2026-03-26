import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    projectId?: string;
    parentId?: string | null;
    title?: string;
  };

  if (!body.projectId) {
    return NextResponse.json({ message: "projectId is required" }, { status: 400 });
  }

  const siblingCount = await prisma.node.count({
    where: {
      projectId: body.projectId,
      parentId: body.parentId ?? null
    }
  });

  const node = await prisma.node.create({
    data: {
      projectId: body.projectId,
      parentId: body.parentId ?? null,
      title: body.title?.trim() || "New Node",
      order: siblingCount,
      blocks: {
        create: {
          content: "",
          source: "user"
        }
      }
    },
    include: {
      blocks: true
    }
  });

  return NextResponse.json(node, { status: 201 });
}
