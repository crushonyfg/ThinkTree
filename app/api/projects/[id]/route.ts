import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const body = (await request.json()) as { title?: string };
  const title = body.title?.trim();

  if (!title) {
    return NextResponse.json({ message: "title is required" }, { status: 400 });
  }

  const project = await prisma.project.update({
    where: { id: params.id },
    data: { title }
  });

  return NextResponse.json(project);
}

export async function DELETE(_: Request, { params }: RouteContext) {
  await prisma.project.delete({
    where: { id: params.id }
  });

  return NextResponse.json({ ok: true });
}
