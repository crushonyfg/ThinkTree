# ThinkTree Implementation Plan

## Summary

This roadmap starts from the current hybrid tree+graph workspace and expands ThinkTree into a human-and-LLM maintained knowledge IDE.
The phases are dependency-ordered so each new layer builds on stable product concepts rather than redefining them later.

Phase 1 is already implemented as the current foundation.
Phase 2 is the next headline delivery and should focus on node-attached chat.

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

### Required schema

Already present:

- `Project`
- `Node`
- `Block`
- `GraphEdge`

### Backend surfaces

Already present:

- project APIs
- node APIs
- block APIs
- graph-edge APIs
- tree fetch API
- local project import/export API

### UI surfaces

Already present:

- project panel
- graph panel
- editor panel
- outline index
- resizable layout

### Done when

- a user can create a project and see a usable workspace immediately
- nodes can be created, renamed, moved, deleted, and edited
- graph relations can be added without breaking the tree
- node positions persist across refresh
- projects can be saved locally and loaded back

## Phase 2: Node-Attached Chat

### Goal

Make chat a first-class node workflow instead of a separate assistant window.
This phase should establish the session model, provider abstraction, scoped retrieval, and `SessionArtifact` creation.

### Schema additions

- `Session`
- `Message`
- `RetrievedContextRef` or equivalent session-scoped retrieval record
- `SessionArtifact`
- optional lightweight provider settings model if local persistence is needed

### Backend surfaces

- create session for a project or primary node
- append message to session
- stream assistant response
- record retrieved context references
- create artifact from a selected response span
- list sessions for a node or project
- list artifacts for a session

### UI changes

- editor/chat toggle in the right-side working surface
- visible node anchor for the active chat
- message timeline with streaming support
- context provenance display
- select-response-span to create artifact
- session list scoped to node and optionally project

### Retrieval behavior

Phase 2 retrieval should remain scoped and simple:

- current node blocks
- ancestor and descendant node summaries within configurable limits
- directly connected graph neighbors
- any minimal attached materials already available

This phase should avoid building the full evidence management system, but it must leave a clean interface for evidence-backed retrieval in Phase 3.

### Done when

- a user can start a multi-turn chat from a node
- the assistant receives scoped project context rather than only raw chat history
- retrieved context is inspectable in the UI
- a selected assistant span can become a `SessionArtifact`
- the chat stack works with local Ollama and OpenAI-compatible providers through one abstraction

## Phase 3: Evidence Layer

### Goal

Introduce grounded project knowledge through reusable evidence records that can be linked to nodes and later used by chat and patch systems.

### Schema additions

- `Evidence`
- `NodeEvidenceLink`
- optional `EvidenceChunk` or extracted preview record if ingestion needs chunking
- optional evidence metadata fields for kind, source path, hash, mime type, and provenance

### Evidence model defaults

- evidence is project-scoped
- nodes link to evidence rather than embedding copies
- evidence kinds include `file_ref`, `path_ref`, `imported_material`, `chat_excerpt`, and `external_link`

### Backend surfaces

- create and update evidence records
- attach and detach evidence from nodes
- import text materials
- register path and file references
- list evidence linked to a node
- expose evidence previews for retrieval and UI inspection

### UI changes

- evidence panel or evidence section within the node workspace
- add evidence from file, path, pasted content, or chat excerpt
- evidence list and preview
- node-evidence linking controls
- evidence-aware context inspector for sessions

### Done when

- a user can attach reusable evidence to nodes
- evidence can point to local paths, imported materials, or chat excerpts
- a session can retrieve node-linked evidence as part of its context
- the UI shows what evidence supports a node

## Phase 4: Patch and Supervision

### Goal

Turn chat and evidence into reviewable structured project updates, with humans explicitly approving or editing the final result.

### Schema additions

- `PatchProposal`
- `PatchOperation`
- `PatchReview`
- optional `PatchSourceLink` for provenance to sessions, artifacts, or imported materials
- supervision records that compare model suggestion and human final action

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
- supervision view that stores model suggestion versus human final action

### Done when

- a user can ask the model to update the tree from new material
- the system produces a structured patch instead of mutating the project directly
- the user can review and modify the proposal before apply
- accepted changes are traceable to their session or evidence source

## Phase 5: History and Export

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

## Phase 6: Desktop, Tools, and Knowledge-Graph Expansion

### Goal

Prepare ThinkTree for deeper local workflows, agent integration, and richer graph semantics once the core product loop is stable.

### Major capabilities

- desktop or IDE shell packaging
- local workspace integration
- richer tool APIs for external agents
- skills-oriented automation surfaces
- expanded relation vocabulary and graph behaviors

### Schema and interface additions

- richer `GraphEdge.relationType` vocabulary
- optional graph metadata for confidence, source, or inferred status
- tool-facing APIs for reading tree, graph, node context, evidence, and patches
- optional local index or background job model for desktop workloads

### UI changes

- desktop-ready shell behavior
- stronger keyboard and multi-pane workflows
- relation authoring tools beyond simple related edges
- optional graph-focused views for citation or wiki-like exploration

### Done when

- external agents can interact with ThinkTree through stable product-level tools
- the product can support richer knowledge-graph relations without changing the core tree model
- desktop packaging feels like an extension of the web workflow, not a separate rewrite

## Cross-Phase Implementation Rules

### Structural rules

- keep `parentId` as the canonical tree structure
- keep `GraphEdge` separate from tree hierarchy
- keep virtual chat-derived objects as `SessionArtifact`, not `Node`
- keep evidence project-scoped and linkable to many nodes

### Product rules

- chat should be anchored to project structure
- model retrieval should stay inspectable
- AI should propose changes before applying them
- provenance should be retained across sessions, evidence, and patches

### Platform rules

- design for web-first delivery
- keep interfaces clean enough for later desktop packaging
- treat provider integration as adapter-based from the beginning

## Immediate Next Build Target

The next implementation target after the current repository state is Phase 2.
That work should be considered successful when ThinkTree can support node-attached chat with scoped retrieval and artifact creation without yet requiring the full evidence management UI.

In practical terms, the next slice should deliver:

- `Session`, `Message`, and `SessionArtifact`
- provider abstraction for Ollama and OpenAI-compatible APIs
- editor/chat toggle in the main workspace
- inspectable retrieval from the current tree and graph
- artifact creation from selected assistant output
