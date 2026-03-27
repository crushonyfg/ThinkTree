import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildSessionContext } from "@/lib/chat-context";
import { generateAssistantReply } from "@/lib/chat-providers";
import { normalizeProviderKey, normalizeScopeMode, serializeSessionDetail } from "@/lib/session-records";

type RouteContext = {
  params: {
    id: string;
  };
};

export async function POST(request: Request, { params }: RouteContext) {
  const body = (await request.json()) as {
    content?: string;
    providerKey?: string;
    scopeMode?: string;
  };

  const content = body.content?.trim();
  if (!content) {
    return NextResponse.json({ message: "content is required" }, { status: 400 });
  }

  const session = await prisma.session.findUnique({
    where: { id: params.id },
    include: {
      messages: {
        orderBy: { createdAt: "asc" }
      }
    }
  });

  if (!session) {
    return NextResponse.json({ message: "Session not found" }, { status: 404 });
  }

  const providerKey = normalizeProviderKey(body.providerKey ?? session.providerKey);
  const scopeMode = normalizeScopeMode(body.scopeMode ?? session.scopeMode);

  const userMessage = await prisma.message.create({
    data: {
      sessionId: session.id,
      role: "user",
      content,
      providerKey
    }
  });

  const context = await buildSessionContext(session.projectId, session.primaryNodeId, scopeMode);
  const reply = await generateAssistantReply({
    requestedProviderKey: providerKey,
    context,
    messages: [...session.messages, userMessage].map((message) => ({
      role: message.role as "user" | "assistant" | "system",
      content: message.content
    }))
  });

  await prisma.message.create({
    data: {
      sessionId: session.id,
      role: "assistant",
      content: reply.content,
      providerKey: reply.providerKey,
      providerName: reply.providerName,
      metadata: JSON.stringify({
        model: reply.model,
        fallbackReason: reply.fallbackReason ?? null,
        contextStats: context.stats,
        scopeMode
      })
    }
  });

  const updatedSession = await prisma.session.update({
    where: { id: session.id },
    data: {
      providerKey: reply.providerKey,
      scopeMode,
      retrievedContext: context.promptContext
    },
    include: {
      messages: {
        orderBy: { createdAt: "asc" }
      },
      artifacts: {
        orderBy: [{ createdAt: "desc" }]
      }
    }
  });

  return NextResponse.json(serializeSessionDetail(updatedSession), { status: 201 });
}