# ThinkTree Agent Skills

This document is a project-local skills brief for external agents, Codex sessions, or future tool-using chat.
Its purpose is simple: explain how to inspect a ThinkTree project, what operations are supported today, and what workflow an agent should follow when it wants to update knowledge safely.

## Core Rule

Do not silently mutate ThinkTree when the patch workflow is available.
The preferred loop is:

1. read project structure
2. inspect the anchor node and nearby context
3. search for supporting nodes or evidence
4. review recent audit history when relevant
5. prepare a structured patch proposal
6. let a human review it
7. apply only after approval

Direct mutation APIs exist because the app itself needs them, but external agents should prefer the patch surface whenever the change is material.

## Mental Model

ThinkTree is not a flat document.
It has several layers:

- `Project`: the top-level container
- `Node`: the readable structural unit in the canonical tree, with a dedicated `summary/purpose` layer before detailed blocks
- `Block`: Markdown content inside a node
- `GraphEdge`: semantic relation between nodes, separate from hierarchy
- `Evidence`: reusable grounding material linked to one or more nodes
- `PatchProposal` + `PatchOperation`: reviewable change request
- `ChangeLogEntry`: structured audit trail for important actions

## Recommended Read Workflow

### 1. Read the project structure

Primary endpoint:

- `GET /api/tooling/tree?projectId=<projectId>`

Use this when you need:

- the full tree
- flattened nodes with paths
- node purpose summaries
- semantic graph edges
- project-level stats

This is the best first call for orientation.

### 2. Inspect a node-centered context window

Primary endpoint:

- `GET /api/tooling/context?projectId=<projectId>&nodeId=<nodeId>&scopeMode=node+graph`

Supported `scopeMode` values:

- `node`
- `node+graph`
- `project`

Use this when you need:

- the anchor node
- anchor purpose/summary
- ancestors
- descendants
- related graph nodes
- linked evidence snippets
- a prompt-oriented context bundle

This is the best call before proposing a patch anchored to one node.

### 3. Search for additional structure

Node search:

- `GET /api/tooling/nodes/search?projectId=<projectId>&query=<query>`

Evidence search:

- `GET /api/evidence/search?projectId=<projectId>&query=<query>`

Use these when the initial context is not enough and you need to widen the search surface.

### 4. Inspect evidence directly

List project evidence:

- `GET /api/evidence?projectId=<projectId>`

List evidence linked to one node:

- `GET /api/evidence?projectId=<projectId>&nodeId=<nodeId>`

Read one evidence record:

- `GET /api/evidence/<evidenceId>`

Read managed file content when available:

- `GET /api/evidence/<evidenceId>/content`

Download managed file:

- `GET /api/evidence/<evidenceId>/file`

### 5. Inspect recent audit history

Read recent project changes:

- `GET /api/projects/<projectId>/changelog`

Use this when you need to understand:

- what a human changed manually
- which proposals were applied or rejected
- the recent audit trail before proposing more changes

## Supported Mutation Surfaces

## Node operations

Direct app endpoints:

- `POST /api/nodes`
- `PATCH /api/nodes/<nodeId>`
- `DELETE /api/nodes/<nodeId>`

Through patch proposals, supported node actions are:

- create node
- update node
- delete node

Typical patch payloads include:

- `parentId`
- `title`
- `summary`
- `x`, `y`
- graph display settings
- optional `blocks` when creating a node

## Block operations

Direct app endpoints:

- `POST /api/blocks`
- `PATCH /api/blocks/<blockId>`
- `DELETE /api/blocks/<blockId>`

Through patch proposals, supported block actions are:

- create block
- update block
- delete block

Typical patch payloads include:

- `nodeId`
- `content`
- `source`

## Graph relation operations

Direct app endpoints:

- `POST /api/graph-edges`
- `DELETE /api/graph-edges/<edgeId>`

Through patch proposals, supported graph-edge actions are:

- create relation
- update relation
- delete relation

Typical patch payloads include:

- `sourceNodeId`
- `targetNodeId`
- `relationType`
- `direction`
- `label`

## Evidence operations

Direct app endpoints:

- `POST /api/evidence`
- `PATCH /api/evidence/<evidenceId>`
- `DELETE /api/evidence/<evidenceId>`
- `POST /api/evidence/import-file`
- `POST /api/evidence/<evidenceId>/links`
- `DELETE /api/evidence/<evidenceId>/links`
- `POST /api/evidence/<evidenceId>/promote`

Through patch proposals, supported evidence actions are:

- create evidence
- update evidence
- delete evidence
- attach evidence to a node
- detach evidence from a node

Typical evidence fields include:

- `title`
- `kind`
- `storageMode`
- `content`
- `sourcePath`
- `sourceUrl`
- `managedPath`
- `nodeLinks`

## Preferred Patch Workflow

### Create a proposal

- `POST /api/patch-proposals`

### Inspect a proposal

- `GET /api/patch-proposals/<proposalId>`

### Approve and apply

- `POST /api/patch-proposals/<proposalId>/apply`

### Reject

- `POST /api/patch-proposals/<proposalId>/reject`

### Delete queued or rejected proposal

- `DELETE /api/patch-proposals/<proposalId>`

Current rule:

- applied proposals are kept for audit and cannot be deleted

## Supported Patch Operation Types

### `entityType = node`

Supported `actionType` values:

- `create`
- `update`
- `delete`

### `entityType = block`

Supported `actionType` values:

- `create`
- `update`
- `delete`

### `entityType = graph_edge`

Supported `actionType` values:

- `create`
- `update`
- `delete`

### `entityType = evidence`

Supported `actionType` values:

- `create`
- `update`
- `delete`

### `entityType = evidence_link`

Supported `actionType` values:

- `attach`
- `detach`

## Example Task Strategy

If an agent is asked to update a project from new material, it should:

1. call `/api/tooling/tree` to understand the whole structure
2. read node summaries before expanding into detailed blocks
3. call `/api/tooling/context` for the likely anchor node
4. search nodes or evidence if context is incomplete
5. inspect `/api/projects/<projectId>/changelog` if recent human edits may matter
6. decide whether the new information implies:
   - a new node
   - a node summary change
   - a block update
   - a new relation
   - new evidence
   - a new evidence link
7. submit a patch proposal instead of mutating the tree directly
8. wait for human review before apply

## Current Limitations

Agents should know these limits today:

- partial patch apply is not implemented yet
- queued proposals are not editable in place yet
- direct review in the UI exists, but external agents still create proposals through the API
- project export is currently `.thinktree.json`; full portable package export with managed evidence is a later phase
- managed evidence import is stronger than external path references because the file stays inside ThinkTree-controlled storage
- changelog exists now, but snapshots and restore are the next versioning layer
