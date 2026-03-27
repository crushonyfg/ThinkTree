import type { ChangeLogEntry, Prisma, PrismaClient } from "@prisma/client";
import type { ChangeLogEntryRecord } from "@/lib/types";

type ChangeLogClient = PrismaClient | Prisma.TransactionClient;

type AppendChangeLogInput = {
  projectId: string;
  patchProposalId?: string | null;
  actorType?: string;
  actionType: string;
  entityType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  summary: string;
  beforeState?: unknown;
  afterState?: unknown;
  metadata?: unknown;
};

function serializeJson(value: unknown) {
  if (value === undefined) {
    return null;
  }
  return JSON.stringify(value ?? null);
}

function parseJson(value: string | null) {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export async function appendChangeLog(client: ChangeLogClient, input: AppendChangeLogInput) {
  return client.changeLogEntry.create({
    data: {
      projectId: input.projectId,
      patchProposalId: input.patchProposalId ?? null,
      actorType: input.actorType?.trim() || "user",
      actionType: input.actionType,
      entityType: input.entityType,
      targetId: input.targetId ?? null,
      targetLabel: input.targetLabel?.trim() || null,
      summary: input.summary,
      beforeState: serializeJson(input.beforeState),
      afterState: serializeJson(input.afterState),
      metadata: serializeJson(input.metadata)
    }
  });
}

export function serializeChangeLogEntry(entry: ChangeLogEntry): ChangeLogEntryRecord {
  return {
    id: entry.id,
    projectId: entry.projectId,
    patchProposalId: entry.patchProposalId,
    actorType: entry.actorType,
    actionType: entry.actionType,
    entityType: entry.entityType,
    targetId: entry.targetId,
    targetLabel: entry.targetLabel,
    summary: entry.summary,
    beforeState: parseJson(entry.beforeState),
    afterState: parseJson(entry.afterState),
    metadata: parseJson(entry.metadata),
    createdAt: entry.createdAt.toISOString()
  };
}
