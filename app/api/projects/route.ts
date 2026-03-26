import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const projects = await prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      _count: {
        select: { nodes: true }
      }
    }
  });

  return NextResponse.json(projects);
}

export async function POST(request: Request) {
  const body = (await request.json()) as { title?: string };
  const title = body.title?.trim() || "Untitled Project";

  const project = await prisma.project.create({
    data: {
      title,
      nodes: {
        create: {
          title: "Root",
          order: 0,
          blocks: {
            create: {
              content: `# ${title}\n\nStart outlining the core context, goals, and structure for this project here.`,
              source: "user"
            }
          }
        }
      }
    }
  });

  return NextResponse.json(project, { status: 201 });
}
