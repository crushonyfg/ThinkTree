import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function DELETE(_: Request, { params }: RouteContext) {
  const edge = await prisma.graphEdge.findUnique({
    where: { id: params.id }
  });

  if (!edge) {
    return NextResponse.json({ message: "Graph edge not found" }, { status: 404 });
  }

  await prisma.graphEdge.delete({
    where: { id: params.id }
  });

  return NextResponse.json({ ok: true });
}
