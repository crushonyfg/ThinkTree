# Change Log API Reference

This document describes the current structured audit trail surface in ThinkTree.
The goal is to keep human edits, evidence changes, and patch decisions inspectable before full snapshot and branch support arrives.

## Scope

The current change log layer records structured events for important project mutations, including:

- node create, update, move, and delete
- block create, update, and delete
- graph relation create and delete
- evidence create, update, delete, import, attach, detach, and promote
- patch proposal create, apply, reject, and delete

This now powers the first workspace `History` tab and remains a foundation layer for future:

- snapshots
- restore
- branches
- supervision analytics

## Workspace History Tab

The right-side workspace now includes a `History` tab backed by this endpoint.
It currently provides:

- grouped timeline browsing by day
- actor, entity, and action badges
- patch-linked markers when a change came from proposal review
- structured `before` / `after` payload display when available
- expandable metadata for deeper inspection
- manual refresh of the live audit trail

This tab is intentionally log-first.
The next versioning layer should extend the same surface with snapshots, savepoints, and restore actions rather than replacing it with a separate screen.

## Data Model

Schema lives in [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\prisma\schema.prisma](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\prisma\schema.prisma).

### `ChangeLogEntry`

Fields:

- `id`
- `projectId`
- `patchProposalId`
- `actorType`
- `actionType`
- `entityType`
- `targetId`
- `targetLabel`
- `summary`
- `beforeState`
- `afterState`
- `metadata`
- `createdAt`

The JSON fields are stored as strings in the database and parsed back into objects in the API layer.

## Shared Helpers

Logging helper and serializer live in:

- [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\change-log.ts](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\change-log.ts)

## Endpoints

### `GET /api/projects/:id/changelog`

Fetch recent change log entries for one project.

Query params:

- `limit` optional, default `50`, max `200`

Returns newest-first structured entries.

## Current Behavior Notes

### Actor types

Current entries mostly use:

- `user`

This is intentional for now because the app is still mostly human-driven.
Future entries should expand toward:

- `codex`
- `session`
- `tooling`
- `system`

### Patch linkage

When a log entry is caused by a patch proposal decision, `patchProposalId` is populated when possible.
Applied patch proposals are preserved for audit, so the link remains stable.
Deleted queued proposals are still logged, but their relation pointer may become null after deletion; the deleted proposal id should still be preserved in metadata when relevant.

## What This Enables Next

This foundation now supports:

- the workspace History tab
- inspection of manual edits, evidence updates, and patch decisions

And it is specifically meant to support next:

- automatic savepoints before patch apply
- snapshot restore
- branch heads that point at known savepoints
- supervision analysis of how human reviewers changed or rejected model proposals