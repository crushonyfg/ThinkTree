import type { Message, Session, SessionArtifact } from "@prisma/client";
import type {
  ChatProviderKey,
  MessageRecord,
  SessionArtifactKind,
  SessionArtifactRecord,
  SessionArtifactStatus,
  SessionDetail,
  SessionScopeMode,
  SessionSummary
} from "@/lib/types";

export function normalizeProviderKey(value: string | null | undefined): ChatProviderKey {
  return value === "ollama" || value === "openai-compatible" ? value : "mock";
}

export function normalizeScopeMode(value: string | null | undefined): SessionScopeMode {
  if (value === "node" || value === "project") {
    return value;
  }
  return "node+graph";
}

export function normalizeArtifactKind(value: string | null | undefined): SessionArtifactKind {
  if (value === "summary" || value === "question" || value === "equation" || value === "insight") {
    return value;
  }
  return "note";
}

export function normalizeArtifactStatus(value: string | null | undefined): SessionArtifactStatus {
  if (value === "promoted" || value === "discarded") {
    return value;
  }
  return "virtual";
}

export function buildDefaultSessionTitle(nodeTitle: string | null | undefined, existingCount: number) {
  return `${nodeTitle?.trim() || "Project"} Chat ${existingCount + 1}`;
}

function clipPreview(value: string, max = 140) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= max) {
    return normalized;
  }
  return `${normalized.slice(0, max - 3).trimEnd()}...`;
}

export function serializeMessage(message: Message): MessageRecord {
  return {
    id: message.id,
    sessionId: message.sessionId,
    role: message.role as MessageRecord["role"],
    content: message.content,
    providerKey: message.providerKey ? normalizeProviderKey(message.providerKey) : null,
    providerName: message.providerName,
    metadata: message.metadata,
    createdAt: message.createdAt.toISOString(),
    updatedAt: message.updatedAt.toISOString()
  };
}

export function serializeArtifact(artifact: SessionArtifact): SessionArtifactRecord {
  return {
    id: artifact.id,
    sessionId: artifact.sessionId,
    sourceMessageId: artifact.sourceMessageId,
    nodeId: artifact.nodeId,
    title: artifact.title,
    content: artifact.content,
    kind: normalizeArtifactKind(artifact.kind),
    status: normalizeArtifactStatus(artifact.status),
    createdAt: artifact.createdAt.toISOString(),
    updatedAt: artifact.updatedAt.toISOString()
  };
}

export function serializeSessionSummary(
  session: Session & {
    _count?: {
      messages: number;
      artifacts: number;
    };
    messages?: Message[];
    artifacts?: SessionArtifact[];
  }
): SessionSummary {
  const latestMessage = session.messages?.[0];
  return {
    id: session.id,
    projectId: session.projectId,
    primaryNodeId: session.primaryNodeId,
    title: session.title,
    providerKey: normalizeProviderKey(session.providerKey),
    scopeMode: normalizeScopeMode(session.scopeMode),
    status: session.status,
    retrievedContext: session.retrievedContext,
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
    messageCount: session._count?.messages ?? session.messages?.length ?? 0,
    artifactCount: session._count?.artifacts ?? session.artifacts?.length ?? 0,
    latestMessagePreview: latestMessage ? clipPreview(latestMessage.content) : null
  };
}

export function serializeSessionDetail(
  session: Session & {
    messages: Message[];
    artifacts: SessionArtifact[];
  }
): SessionDetail {
  return {
    ...serializeSessionSummary({
      ...session,
      _count: {
        messages: session.messages.length,
        artifacts: session.artifacts.length
      },
      messages: [...session.messages].slice(-1)
    }),
    messages: session.messages.map(serializeMessage),
    artifacts: session.artifacts.map(serializeArtifact)
  };
}