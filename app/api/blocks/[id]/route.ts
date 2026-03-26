import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const body = (await request.json()) as { content?: string };

  const block = await prisma.block.update({
    where: { id: params.id },
    data: {
      content: body.content ?? ""
    }
  });

  await prisma.node.update({
    where: { id: block.nodeId },
    data: {
      manualEditedAt: new Date()
    }
  });

  return NextResponse.json(block);
}

export async function DELETE(_: Request, { params }: RouteContext) {
  const block = await prisma.block.findUnique({
    where: { id: params.id }
  });

  if (!block) {
    return NextResponse.json({ message: "Block not found" }, { status: 404 });
  }

  await prisma.block.delete({
    where: { id: params.id }
  });

  await prisma.node.update({
    where: { id: block.nodeId },
    data: {
      manualEditedAt: new Date()
    }
  });

  return NextResponse.json({ ok: true });
}
