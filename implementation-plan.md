# ThinkTree Implementation Plan

## Summary

ThinkTree now has a usable first end-to-end maintenance surface:

- the tree remains canonical and readable
- each node has a dedicated purpose layer through `Node.summary`
- the graph supports semantic relations and layout
- evidence is project-scoped, reusable, and can be imported into managed project storage
- retrieval APIs expose project context in tool-shaped form
- patch proposals can be reviewed and accepted or rejected through a direct-review workflow
- structured change logs now capture key manual edits and patch decisions

That means the current repository has completed the foundational slice of Phase 1 plus the first implementation of evidence, retrieval, patch review, and audit logging.
The next milestone is to add snapshots and restore on top of the new changelog layer before deeper Codex and tool-using chat automation lands.

## Current State Snapshot

Implemented now:

- project CRUD
- node CRUD
- node purpose summaries
- block CRUD
- hybrid tree + graph workspace
- persisted node and evidence coordinates
- semantic graph edges separate from hierarchy
- outline index synchronized with graph selection
- Markdown source and preview with math rendering
- managed evidence import and evidence graph projection
- evidence promotion into nodes
- retrieval APIs for tree, context, node search, and evidence search
- reviewable patch proposals with direct review and queue-based review
- structured change-log entries for key user actions and patch decisions

Not implemented yet:

- snapshots and restore
- branch heads or branch switching
- partial patch apply
- editable queued proposals
- deep visual graph diffs for review
- zip-based portable export
- tool-using chat on top of the retrieval and patch contract
- Codex / skills integration over the full patch loop

## Phase 1: Current Foundation

### Goal

Ship the core project workspace where hierarchy remains canonical, graph relations coexist with it, and Markdown content is editable in a readable interface.

### Status

Implemented.

### Delivered capabilities

- project CRUD
- node CRUD
- block CRUD
- hybrid tree + graph workspace
- persisted node coordinates and style
- semantic graph edges separate from hierarchy
- outline index synchronized with graph selection
- Markdown source and preview
- local project export and import
- initial node-attached chat scaffold

## Phase 2A: Evidence and Retrieval Surface

### Goal

Make ThinkTree queryable and grounded before expanding provider-centric chat behavior.

### Status

First implementation complete.

### Delivered capabilities

- `Evidence` and `NodeEvidenceLink`
- project-scoped reusable evidence records
- managed evidence file import into project-local storage
- evidence search API
- node search API
- tool-shaped tree API
- tool-shaped context API
- evidence projection into the graph

### Remaining follow-on work

- richer validation and snapshot metadata for linked external evidence
- stronger preview support for more file types
- portable export that includes managed evidence files

## Phase 2B: Tool and Mutation Surface

### Goal

Turn ThinkTree into a system that external agents can safely operate through explicit actions rather than hidden UI workflows.

### Status

Foundational implementation complete.

### Delivered capabilities

- reusable retrieval endpoints for tree, nodes, evidence, and scoped context
- dedicated node purpose summaries that make retrieval more skill-like
- existing mutation APIs for nodes, blocks, graph edges, and evidence
- stable request/response contracts that a future skills layer can call

### Remaining deliverables

- more formal product-level tool wrappers where direct app endpoints are still too UI-shaped
- example Codex maintenance workflows against live projects
- tighter provenance between retrieval calls and proposed patches

## Phase 2C: Patch and Review Surface

### Goal

Shift from silent mutation to reviewable structured updates.
The experience should feel closer to reviewing a pull request than mutating a database row.

### Status

First implementation complete.

### Delivered capabilities

- `PatchProposal` and `PatchOperation`
- proposal list and detail endpoints
- apply and reject endpoints
- direct review mode for live drafts
- queued proposal review mode for manual or collaborative use
- human-readable impact summary and location-aware operation cards
- before and after previews plus raw JSON fallback

### Remaining follow-on work

- partial apply
- editable queued proposals
- stronger diff rendering for blocks, graph changes, and evidence changes
- graph-aligned visual review overlays for affected nodes, edges, and proposed virtual objects
- richer provenance links back to sessions and imported materials

## Phase 2D: History and Savepoint Foundation

### Goal

Make ThinkTree auditable before it becomes more autonomous.
This phase is the bridge from reviewable patches to true restore, snapshots, and later branches.

### Status

Foundational implementation in progress.

### Delivered capabilities

- `ChangeLogEntry`
- project changelog endpoint
- structured logging for key manual edits and patch decisions
- first workspace History tab wired to the changelog endpoint

### Remaining deliverables

- `ProjectSnapshot`
- snapshot create and restore endpoints
- automatic pre-apply savepoints for patch application
- grouped history timeline that combines logs and, later, snapshots in one place

## Phase 3: Snapshots, Restore, and Branch-Ready Versioning

### Goal

Add reliable rollback and savepoint semantics before full branch workflows or deeper agent autonomy.

### Required capabilities

- named savepoints
- restore from snapshot
- diff against snapshot
- branch-ready data model or branch heads that reference snapshot history

### Done when

- a user can safely revert a project after a bad patch or manual edit
- major project states can be named and revisited
- the storage model is ready for later branch workflows without rewriting the whole app

## Phase 4: Node-Attached Tool-Using Chat and Codex Integration

### Goal

Rebuild chat and external agent workflows on top of retrieval, logging, and patch surfaces so assistants become real ThinkTree operators.

### Required capabilities

- editor/chat toggle that reuses the same retrieval contract
- node-anchored sessions with inspectable retrieval provenance
- Codex or external agents reading ThinkTree through documented tools
- agents proposing patch proposals instead of mutating structure directly
- `SessionArtifact` creation from selected response spans
- artifact promotion into evidence, nodes, or patch inputs

### Done when

- a user can ask an assistant to update the tree from new material
- the assistant retrieves additional ThinkTree context through explicit tools
- the assistant returns a patch proposal for human review
- the same underlying workflow works in both the web app and external agent contexts

## Phase 5: Portable Export, Desktop, and Knowledge-Graph Expansion

### Goal

Prepare ThinkTree for deeper local workflows, richer relation semantics, portable packaging, and desktop/IDE packaging once the core maintenance loop is stable.

### Major capabilities

- portable package or zip export including managed evidence
- desktop or IDE shell packaging
- local workspace integration
- richer tool APIs for external agents
- expanded relation vocabulary and graph behaviors
- better indexing and background task support

### Done when

- another ThinkTree instance can import a portable package cleanly
- external agents can interact with ThinkTree through stable product-level tools
- the product can support richer knowledge-graph relations without changing the core tree model
- desktop packaging feels like an extension of the web workflow, not a separate rewrite

## Cross-Phase Implementation Rules

### Structural rules

- keep `parentId` as the canonical tree structure
- keep `GraphEdge` separate from tree hierarchy
- keep evidence project-scoped and linkable to many nodes
- keep node purpose in a dedicated `summary` field, not buried in the first block
- keep virtual chat-derived objects as `SessionArtifact`, not `Node`

### Product rules

- chat should be anchored to project structure
- model retrieval should stay inspectable
- AI should propose changes before applying them whenever the change is material
- provenance should be retained across sessions, evidence, patches, and change logs
- rollback should be possible before high-autonomy workflows expand

### Tooling rules

- retrieval APIs should be reusable by UI, chat, and external agents
- explicit tool surfaces should be preferred over hidden frontend-only behaviors
- provider integration should remain adapter-based and secondary to the project maintenance workflow

## Immediate Next Build Target

The next implementation target is snapshot and savepoint support on top of the changelog foundation and the new History tab.

In practical terms, the next slice should deliver:

- `ProjectSnapshot`
- snapshot create and restore routes
- automatic pre-apply savepoints for patch application
- build snapshots and savepoints into the existing History tab so logs and restore points live in one review surface
- a versioning model that is branch-ready before full branch UX arrives
