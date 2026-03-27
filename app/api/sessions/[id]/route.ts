import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeSessionDetail } from "@/lib/session-records";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function GET(_: Request, { params }: RouteContext) {
  const session = await prisma.session.findUnique({
    where: { id: params.id },
    include: {
      messages: {
        orderBy: { createdAt: "asc" }
      },
      artifacts: {
        orderBy: [{ createdAt: "desc" }]
      }
    }
  });

  if (!session) {
    return NextResponse.json({ message: "Session not found" }, { status: 404 });
  }

  return NextResponse.json(serializeSessionDetail(session));
}