# Phase 2A API Reference

This document captures the current Phase 2A backend surface for ThinkTree.
It is meant to support three use cases:

- manual review of the current implementation
- frontend work for the upcoming Evidence UI
- future agent and skills integration

Phase 2A is intentionally backend-first. The goal is to make ThinkTree readable and operable as a structured knowledge system before deeper model-provider work.

## Scope

Phase 2A currently covers:

- `Evidence` records at the project level
- `NodeEvidenceLink` records that attach evidence to nodes
- tool-shaped retrieval endpoints for project context, tree/graph structure, and node search
- evidence-aware context assembly reused by the existing chat scaffold
- project-managed evidence file storage plus preview and download routes
- draggable evidence graph projection and evidence-to-node promotion

Phase 2A does not yet cover:

- patch proposal generation and review
- tool-calling chat loops
- export/import for evidence, sessions, or artifacts

## Data Model

The current schema additions live in [`prisma/schema.prisma`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/prisma/schema.prisma).

### `Evidence`

Project-scoped grounding material.

Fields:

- `id`
- `projectId`
- `title`
- `kind`
- `content`
- `sourcePath`
- `sourceUrl`
- `mimeType`
- `metadata`
- `x`
- `y`
- `storageMode`
- `managedPath`
- `originalFilename`
- `fileSizeBytes`
- `createdAt`
- `updatedAt`

Current supported `kind` values:

- `file_ref`
- `path_ref`
- `imported_material`
- `chat_excerpt`
- `external_link`

Current supported `storageMode` values:

- `inline`
- `linked_file`
- `external_link`
- `managed_file`

### `NodeEvidenceLink`

Attaches an evidence record to a node without duplicating the evidence itself.

Fields:

- `id`
- `nodeId`
- `evidenceId`
- `role`
- `note`
- `createdAt`
- `updatedAt`

Current supported `role` values:

- `supports`
- `context`
- `reference`
- `derived`

## Shared Response Types

Shared API-facing types live in [`lib/types.ts`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/lib/types.ts).

The main Phase 2A response types are:

- `EvidenceRecord` now also carries `x`, `y`, `storageMode`, `managedPath`, `originalFilename`, `fileSizeBytes`, `fileExists`, `downloadUrl`, and `contentUrl`
- `EvidenceLinkRecord`
- `ToolProjectContextResponse`
- `ToolTreeNodeRecord`
- `ToolProjectTreeResponse`
- `ToolNodeSearchResult`

Serialization helpers live in:

- [`lib/evidence-records.ts`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/lib/evidence-records.ts)
- [`lib/tooling-records.ts`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/lib/tooling-records.ts)

## Evidence Endpoints

### `GET /api/evidence`

List evidence for a project.

Query params:

- `projectId` required
- `nodeId` optional
- `kind` optional
- `query` optional
- `limit` optional

Behavior:

- filters by project
- optionally filters to evidence linked to a specific node
- optionally filters by evidence kind
- optionally performs lightweight text matching on title, content, `sourcePath`, and `sourceUrl`
- returns node link metadata including node title and tree path

### `POST /api/evidence`

Create a project-scoped evidence record, optionally with initial node links.

Request body:

```json
{
  "projectId": "project_id",
  "title": "Paper Notes",
  "kind": "imported_material",
  "content": "Imported notes or excerpt text",
  "sourcePath": "C:\\\\notes\\\\paper.md",
  "sourceUrl": null,
  "mimeType": "text/markdown",
  "metadata": "{\"origin\":\"manual\"}",
  "nodeLinks": [
    {
      "nodeId": "node_id",
      "role": "supports",
      "note": "Supports this section"
    }
  ]
}
```

Behavior:

- validates that all linked nodes belong to the same project
- creates the evidence record
- accepts optional `x` and `y` coordinates for graph placement
- creates initial `NodeEvidenceLink` rows when provided

### `GET /api/evidence/:id`

Load one evidence record with its attached node links.

### `POST /api/evidence/import-file`

Import a real file into the project-managed evidence directory and attach it to a node immediately.

Request body: multipart form data

- `projectId` required
- `nodeId` required
- `file` required
- `title` optional
- `role` optional
- `note` optional

Behavior:

- creates an `Evidence` row with `storageMode = managed_file`
- copies the file into `.thinktree-data/projects/<projectId>/evidence/<evidenceId>/...`
- stores filename, managed path, mime type, and size metadata
- extracts a text snapshot when the imported file is text-readable
- creates the initial `NodeEvidenceLink` to the selected node

### `GET /api/evidence/:id/file`

Return the current managed file bytes for a managed evidence record.

Query params:

- `download=1` optional to force attachment download

### `GET /api/evidence/:id/content`

Return text content for preview or retrieval.

Behavior:

- for inline/linked/url evidence, returns stored `content`
- for managed text files, reads the current file from project storage
- returns `404` when the managed file is missing
- returns `415` when the managed file is not text-readable in the preview surface

### `PATCH /api/evidence/:id`

Update title, kind, content, source fields, mime type, metadata, or graph coordinates (`x` / `y`).

### `POST /api/evidence/:id/promote`

Promote an evidence record into a real node.

Request body:

```json
{
  "parentId": "optional_parent_node_id"
}
```

Behavior:

- creates a new node in the same project
- defaults the node title from the evidence title
- seeds the new node block from the evidence content
- reuses the evidence graph position for the new node when available
- creates a `NodeEvidenceLink` with role `derived` back to the source evidence

### `DELETE /api/evidence/:id`

Delete the evidence record and its links.

### `GET /api/evidence/search`

Search evidence within a project.

Query params:

- `projectId` required
- `query` required
- `limit` optional

This is a narrower tool-friendly search surface than the list endpoint.

### `POST /api/evidence/:id/links`

Attach existing evidence to an additional node.

Request body:

```json
{
  "nodeId": "node_id",
  "role": "context",
  "note": "Useful background"
}
```

Behavior:

- validates that the target node belongs to the same project
- rejects duplicate `(nodeId, evidenceId, role)` links with `409`

### `DELETE /api/evidence/:id/links`

Detach evidence from a node.

Request body:

```json
{
  "nodeId": "node_id",
  "role": "context"
}
```

If `role` is omitted, all links from the evidence to that node are removed.

## Tooling Endpoints

These routes are designed to be consumed by future skills, Codex workflows, and later tool-using chat.

### `GET /api/tooling/context`

Return a scoped, evidence-aware project context bundle.

Query params:

- `projectId` required
- `nodeId` optional
- `primaryNodeId` optional alias of `nodeId`
- `scopeMode` optional: `node`, `node+graph`, `project`
- `descendantLimit` optional
- `relatedLimit` optional
- `evidenceLimit` optional
- `outlineLimit` optional

Response includes:

- project metadata
- anchor node
- ancestors
- descendants
- related graph nodes
- relevant evidence
- a compiled `promptContext`
- summary stats

Implementation:

- route: [`app/api/tooling/context/route.ts`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/app/api/tooling/context/route.ts)
- builder: [`lib/chat-context.ts`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/lib/chat-context.ts)

### `GET /api/tooling/tree`

Return the full project tree plus semantic graph edges in a tool-friendly form.

Query params:

- `projectId` required

Response includes:

- nested `tree`
- flattened `nodes` with paths and excerpts
- `graphEdges`
- `stats`

This route is useful when an agent needs both the human-readable outline and the graph relation layer.

### `GET /api/tooling/nodes/search`

Search nodes by title or block content.

Query params:

- `projectId` required
- `query` required
- `limit` optional

Response items include:

- `nodeId`
- `title`
- `path`
- `excerpt`
- `matchIn`: `title`, `block`, or `both`

## Current Context Assembly Rules

The current scoped retrieval logic in [`lib/chat-context.ts`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/lib/chat-context.ts) works like this:

- `node`: anchor node, ancestors, descendants, outline focus, relevant evidence
- `node+graph`: everything in `node`, plus graph-related nodes
- `project`: project-level outline and project-level evidence pool

Current defaults:

- descendants: `6`
- related graph nodes: `8`
- evidence records: `6`
- outline focus: `5` for local scope, `10` for project scope

This is still a server-side prebuilt retrieval bundle, not a tool-calling retrieval loop.

## Manual Smoke Test

The simplest manual check is:

1. `GET /api/projects`
2. choose a `projectId`
3. `GET /api/tooling/tree?projectId=...`
4. choose a `nodeId`
5. `POST /api/evidence`
6. `GET /api/evidence?projectId=...`
7. `GET /api/evidence/search?projectId=...&query=...`
8. `GET /api/tooling/context?projectId=...&nodeId=...&scopeMode=node+graph`

Expected confirmation points:

- evidence is created and linked
- evidence search returns the new record
- tooling context includes the evidence in its `evidence` section
- `promptContext` contains a `Relevant evidence:` block
- managed evidence records report a stable `downloadUrl` and `contentUrl`
- managed evidence reports `fileExists: true` after import

## Planned Next Consumers

The next planned surfaces that should consume this API layer are:

- the existing Evidence UI in the right-side workspace
- future `PatchProposal` creation and review
- Codex or skill-driven maintenance workflows
- later tool-using node-attached chat

## Notes

- There is currently no auth layer.
- These routes are internal product APIs, not a formal external public API contract yet.
- If the schema evolves, update this document alongside [`implementation-plan.md`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/implementation-plan.md).
