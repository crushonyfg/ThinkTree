# Patch Proposal API Reference

This document captures the current reviewable patch surface for ThinkTree.
The goal of this layer is simple:

- models or tools should propose structured changes
- humans should review them before they land
- apply should reuse the same mutation semantics as the app itself
- the default user experience should feel like direct review, not like filling in database rows

## Current Product Shape

ThinkTree now has two related review flows on top of the same `PatchProposal` record type.

### 1. Direct Review Mode

This is the default user-facing flow in the web app.
A draft is reviewed immediately in a human-readable panel and, when accepted, the app creates the underlying `PatchProposal` record automatically before applying it.

This preserves:

- auditability
- collaboration history
- compatibility with later external tools

without forcing the user to click a separate `Create Proposal` step first.

### 2. Review Queue Mode

This preserves the explicit queued proposal workflow for:

- manual JSON drafting
- debugging the patch contract
- collaboration and asynchronous review
- future Codex or tooling handoff

## Scope

Current support includes:

- project-scoped `PatchProposal`
- ordered `PatchOperation` records
- proposal list and detail APIs
- apply and reject APIs
- direct review in the web UI
- queued proposal browsing in the web UI

This is intentionally the first reviewable slice, not the final supervision system.
It is enough to validate the patch contract before deeper Codex and tool-using chat integration.

## Data Model

Schema lives in [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\prisma\schema.prisma](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\prisma\schema.prisma).

### `PatchProposal`

Fields:

- `id`
- `projectId`
- `title`
- `summary`
- `status`
- `sourceType`
- `sourceSessionId`
- `sourceEvidenceId`
- `createdAt`
- `updatedAt`

Current `status` values:

- `pending_review`
- `applied`
- `rejected`

Current `sourceType` values:

- `manual`
- `session`
- `tooling`

### `PatchOperation`

Fields:

- `id`
- `proposalId`
- `order`
- `entityType`
- `actionType`
- `targetId`
- `payload`
- `createdAt`
- `updatedAt`

Current `entityType` values:

- `node`
- `block`
- `graph_edge`
- `evidence`
- `evidence_link`

Current `actionType` values:

- `create`
- `update`
- `delete`
- `attach`
- `detach`

## Shared Types and Helpers

Patch-facing types live in [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\types.ts](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\types.ts).
Serialization helpers live in [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\patch-records.ts](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\patch-records.ts).
Apply logic lives in [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\patch-apply.ts](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\patch-apply.ts).

## Endpoints

### `GET /api/patch-proposals`

List proposals for a project.

Query params:

- `projectId` required

Returns summary rows with `operationCount`.

### `POST /api/patch-proposals`

Create a proposal.

Request body:

```json
{
  "projectId": "project_id",
  "title": "Add synthesis node",
  "summary": "Create a child node under 1.2 and seed one Markdown block.",
  "sourceType": "manual",
  "operations": [
    {
      "entityType": "node",
      "actionType": "create",
      "payload": {
        "parentId": "node_id",
        "title": "Synthesis",
        "blocks": [
          {
            "content": "Initial patch-created content.",
            "source": "patch"
          }
        ]
      }
    }
  ]
}
```

Behavior:

- requires at least one operation
- stores operation payload as JSON
- optionally validates `sourceSessionId` and `sourceEvidenceId`
- is used by both manual queueing and direct review flows

### `GET /api/patch-proposals/:id`

Load one proposal with all ordered operations.

### `POST /api/patch-proposals/:id/apply`

Apply a pending proposal transactionally.

Behavior:

- only works when status is `pending_review`
- reuses ThinkTree mutation semantics instead of inventing a separate patch-only path
- updates proposal status to `applied`

### `POST /api/patch-proposals/:id/reject`

Reject a pending proposal.

Behavior:

- only works when status is `pending_review`
- updates proposal status to `rejected`

### `DELETE /api/patch-proposals/:id`

Delete a queued or rejected proposal.

Behavior:

- applied proposals are kept for audit and cannot be deleted
- useful for clearing out review queue noise during manual iteration

## Currently Supported Apply Targets

The first apply engine supports:

- node create, update, delete
- block create, update, delete
- graph edge create, update, delete
- evidence create, update, delete
- evidence-link attach and detach

## UI Surface

The current review UI lives in:

- [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\components\workspace\patch-panel.tsx](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\components\workspace\patch-panel.tsx)
- [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\components\workspace-shell.tsx](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\components\workspace-shell.tsx)

It currently supports:

- drafting a patch from JSON
- live direct review of the current draft
- human-readable impact summary
- operation cards with location-aware descriptions
- before and after text previews
- raw JSON inspection per operation
- saving a draft into the queue as a formal proposal
- selecting queued proposals for review
- apply and reject actions for queued proposals
- direct apply of a draft without a separate manual proposal creation step

## Review Model

The current review UX is intentionally moving toward a PR-like interaction model rather than a raw operation log.

The review panel now emphasizes:

- what kinds of changes are in the patch
- where those changes land in the tree or graph
- what the user should expect before and after apply
- keeping raw JSON available as an advanced view instead of the default view

## Known Limits

Current limits include:

- partial apply is not implemented yet
- users cannot edit a queued proposal in place yet
- block diffing is preview-oriented, not line-accurate git-style diffing yet
- graph and evidence previews are descriptive rather than fully visual diffs
- Codex / skills integration should target this patch surface next, but is not fully wired yet

