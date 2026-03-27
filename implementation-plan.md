# ThinkTree Implementation Plan

## Summary

This roadmap now prioritizes ThinkTree as an agent-operable knowledge system before it becomes a provider-rich chat shell.
The core loop should be: grounded retrieval, explicit mutation surfaces, patch review, then richer in-app chat and provider expansion.

Phase 1 is already implemented as the current tree + graph workspace.
The immediate next milestone is Phase 2A: Evidence and Retrieval Surface.

## Phase 1: Current Foundation

### Goal

Ship the core project workspace where hierarchy remains canonical, graph relations can coexist with it, and Markdown content is editable in a readable interface.

### Key capabilities

- project CRUD
- node CRUD
- block CRUD
- hybrid tree + graph workspace
- persisted node coordinates
- semantic graph edges separate from hierarchy
- outline index synchronized with graph selection
- Markdown source and preview
- local project export and import
- initial node-attached chat scaffold

### Required schema

Already present or partially present:

- `Project`
- `Node`
- `Block`
- `GraphEdge`
- `Session`
- `Message`
- `SessionArtifact`

### Backend surfaces

Already present:

- project APIs
- node APIs
- block APIs
- graph-edge APIs
- tree fetch API
- local project import/export API
- basic session/message/artifact APIs

### UI surfaces

Already present:

- project panel
- graph panel
- editor panel
- outline index
- resizable layout
- editor/chat toggle scaffold

### Done when

- a user can create a project and see a usable workspace immediately
- nodes can be created, renamed, moved, deleted, and edited
- graph relations can be added without breaking the tree
- node positions persist across refresh
- projects can be saved locally and loaded back

## Phase 2A: Evidence and Retrieval Surface

### Goal

Make ThinkTree queryable and grounded before expanding provider-centric chat behavior.
This phase should produce reusable evidence records, node-evidence linking, and stable retrieval APIs that both the UI and external agents can rely on.

### Schema additions

- `Evidence`
- `NodeEvidenceLink`

### Product defaults

- evidence is project-scoped and reusable across nodes
- evidence is linked to nodes rather than duplicated into them
- the initial evidence kinds are `file_ref`, `path_ref`, `imported_material`, `chat_excerpt`, and `external_link`
- retrieval APIs should be shaped for tools and skills, not only for the current web UI

### Backend surfaces

- create and list evidence records
- attach and detach evidence from nodes
- search evidence within a project
- search nodes within a project
- read a project tree through a tool-oriented retrieval API
- build a project or node retrieval context through a dedicated API

### UI changes

UI work is optional in this phase.
The main requirement is that the existing app can consume the new retrieval layer later without redesigning the schema.

### Done when

- a project can store reusable evidence records
- evidence can be linked to multiple nodes
- agents can query project context without scraping UI-specific endpoints
- agents can search nodes and evidence before proposing changes
- chat and future tools can consume the same retrieval foundation

## Phase 2B: Tool and Mutation Surface

### Goal

Turn ThinkTree into a system that external agents can safely operate through explicit actions rather than hidden UI workflows.

### Scope

Use the existing node, block, and graph-edge mutation APIs as the initial foundation, then standardize them into tool-friendly surfaces and skills.
Add evidence mutation alongside them.

### Required capabilities

- read tree
- read graph
- inspect node context
- search nodes
- search evidence
- create evidence
- attach or detach evidence
- create, update, move, and delete nodes
- create, update, and delete blocks
- create, update, and delete semantic graph edges

### Deliverables

- stable tool-shaped endpoints where needed
- skills documentation for ThinkTree maintenance workflows
- clear request and response contracts for external agents such as Codex
- real-world maintenance tests driven through tools rather than manual UI clicking

### Done when

- Codex or another external agent can inspect a ThinkTree project through tools
- the agent can propose or perform safe mutations through explicit APIs
- a test workflow can update a real ThinkTree project from new material without UI-only steps

## Phase 2C: Patch and Review Surface

### Goal

Shift from direct mutation to reviewable structured updates.
The product should feel closer to reviewing a pull request than blindly rewriting knowledge.

### Schema additions

- `PatchProposal`
- `PatchOperation`
- `PatchReview`
- optional provenance links back to sessions, evidence, and imported materials

### Patch scope

Patch proposals must be able to operate on:

- nodes
- blocks
- graph edges
- evidence records
- node-evidence links

### Backend surfaces

- create patch proposal from selected materials
- fetch proposed operations and affected objects
- apply full patch
- reject patch
- partially apply patch
- persist human edits to the proposed patch before apply

### UI changes

- patch review panel
- diff-like operation list
- object-level inspection for affected nodes, blocks, edges, and evidence
- accept, reject, and partial apply actions

### Done when

- a user or external agent can ask the model to update the tree from new material
- the system produces a structured patch instead of mutating the project directly
- a human can review and modify the proposal before apply
- accepted changes are traceable to their session or evidence source

## Phase 3: Node-Attached Tool-Using Chat

### Goal

Rebuild the chat layer on top of the stable retrieval and patch surfaces so that chat becomes a real ThinkTree operator instead of a static prompt wrapper.

### Notes on current state

The repository already contains an early node-attached chat scaffold.
That scaffold is useful for interaction experiments, but it should not define the long-term architecture.
The long-term chat system should sit on top of the retrieval and patch layers from Phase 2A through 2C.

### Required capabilities

- editor/chat toggle in the right-side working surface
- visible node anchor for the active chat
- provider abstraction
- inspectable retrieval provenance
- tool-calling or retrieval-loop behavior over ThinkTree APIs
- `SessionArtifact` creation from selected response spans
- artifact promotion into evidence, nodes, or patch inputs

### Done when

- a user can start a multi-turn chat from a node
- the assistant can retrieve more ThinkTree context through explicit tool surfaces
- the conversation can produce artifacts and patch proposals, not just freeform text
- provider choice becomes an adapter concern rather than the main product bottleneck

## Phase 4: History and Export

### Goal

Make ThinkTree durable and portable through explicit change history, snapshots, revision browsing, and selective export.

### Schema additions

- `ChangeLogEntry`
- `ProjectSnapshot`
- `ExportProfile`
- optional `ExportJob` if background packaging becomes necessary

### Backend surfaces

- create and browse snapshots
- list change log entries
- view project revision history
- restore from snapshot
- export selected subtree and evidence through an export profile
- import exported packages into another workspace

### UI changes

- project history view
- snapshot restore affordance
- export configuration dialog
- subtree and depth selectors
- evidence inclusion selectors

### Done when

- a user can inspect how the knowledge base changed over time
- snapshots and operation logs coexist cleanly
- export can include only a selected subtree and chosen evidence
- another ThinkTree instance can import the exported package

## Phase 5: Desktop, IDE, and Knowledge-Graph Expansion

### Goal

Prepare ThinkTree for deeper local workflows, richer relation semantics, and desktop packaging once the core maintenance loop is stable.

### Major capabilities

- desktop or IDE shell packaging
- local workspace integration
- richer tool APIs for external agents
- expanded relation vocabulary and graph behaviors
- better long-running indexing and background task support

### Schema and interface additions

- richer `GraphEdge.relationType` vocabulary
- optional graph metadata for confidence, source, or inferred status
- optional local index or background job model for desktop workloads

### Done when

- external agents can interact with ThinkTree through stable product-level tools
- the product can support richer knowledge-graph relations without changing the core tree model
- desktop packaging feels like an extension of the web workflow, not a separate rewrite

## Cross-Phase Implementation Rules

### Structural rules

- keep `parentId` as the canonical tree structure
- keep `GraphEdge` separate from tree hierarchy
- keep evidence project-scoped and linkable to many nodes
- keep virtual chat-derived objects as `SessionArtifact`, not `Node`

### Product rules

- chat should be anchored to project structure
- model retrieval should stay inspectable
- AI should propose changes before applying them whenever the change is material
- provenance should be retained across sessions, evidence, and patches

### Tooling rules

- retrieval APIs should be reusable by UI, chat, and external agents
- explicit tool surfaces should be preferred over hidden frontend-only behaviors
- provider integration should remain adapter-based and secondary to the project maintenance workflow

## Immediate Next Build Target

The next implementation target after the current repository state is Phase 2A.
That work should be considered successful when ThinkTree can expose grounded project retrieval through evidence and tool-friendly context APIs.

In practical terms, the next slice should deliver:

- `Evidence` and `NodeEvidenceLink`
- evidence list and search endpoints
- tool-shaped project context retrieval
- tool-shaped node search
- a stable foundation for future skills and Codex-driven maintenance