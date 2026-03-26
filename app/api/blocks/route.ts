import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    nodeId?: string;
    content?: string;
  };

  if (!body.nodeId) {
    return NextResponse.json({ message: "nodeId is required" }, { status: 400 });
  }

  const block = await prisma.block.create({
    data: {
      nodeId: body.nodeId,
      content: body.content ?? "",
      source: "user"
    }
  });

  await prisma.node.update({
    where: { id: body.nodeId },
    data: {
      manualEditedAt: new Date()
    }
  });

  return NextResponse.json(block, { status: 201 });
}
