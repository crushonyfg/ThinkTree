# ThinkTree Product Specification

## Overview

ThinkTree is a structured knowledge workspace for projects that are too large, too iterative, or too collaborative to live in flat notes alone.
It combines a readable tree, node-purpose summaries, a semantic graph, grounded evidence, node-attached chat, a visible history surface, and human-reviewed AI patching into one system.

The product goal is not only to store knowledge, but to help humans and LLMs maintain it together over time.

## Product Thesis

Most project knowledge lives in fragments:

- folders and files
- scattered notes
- chat transcripts
- research snippets
- issue discussions
- mental models that never get written down cleanly

ThinkTree turns that fragmented knowledge into a project-shaped knowledge base:

- readable top-down like an outline
- navigable sideways like a graph
- grounded in evidence
- updateable through conversation
- protected by explicit human review

The long-term product behaves more like a knowledge IDE than a note-taking tool.

## Core Product Principles

### Human readability comes first

The tree is the primary reading surface.
People should be able to skim the top one or two levels and understand the project structure quickly.
Deeper detail should unfold progressively.

### Graph structure adds meaning without breaking the outline

Hierarchy and semantic relations are different things.
The product keeps them separate so that the outline remains readable while the graph captures cross-links such as related ideas, references, citations, support, or contradiction.

### Grounding matters

Important claims should be traceable to evidence such as files, directories, imported materials, or chat excerpts.
Evidence is how ThinkTree avoids becoming a detached summary layer.

### Chat should operate on project structure, not outside it

Chats are not a separate floating assistant panel.
They are anchored to nodes, pull scoped context from the project, and can produce structured outputs that feed back into the tree.

### Humans keep final control

The model can suggest changes, but project structure, node content, relations, and evidence updates should flow through explicit review.

## Product Scope

ThinkTree is designed for:

- research projects
- technical investigations
- codebase understanding
- literature review and synthesis
- long-running product or design thinking
- any project where structure, provenance, and iterative refinement matter

It is not primarily designed as:

- a general-purpose text editor
- a plain chat client
- a document database without structured navigation

## Core Entities

### Project

A project is the top-level knowledge container.
It owns nodes, graph edges, evidence, sessions, patches, history, and export profiles.

### Node

`Node` is the human-readable structural anchor of the system.
It lives in the canonical tree through `parentId`, and it holds the conceptual units a person reads and edits.

Typical node responsibilities:

- define a topic, section, concept, or task area
- contain one or more Markdown blocks
- own a place in the outline
- connect to evidence and graph relations
- act as the anchor for chat sessions

### Block

`Block` is editable node content, usually Markdown.
Blocks support direct human editing and later become one of the patchable units in the AI-assisted workflow.

### GraphEdge

`GraphEdge` stores semantic relationships separately from the tree.
It does not replace hierarchy.
It overlays semantic meaning such as:

- `related`
- `citation`
- `reference`
- `supports`
- `contradicts`

The relation system must stay extensible because later knowledge-graph features will need richer semantics.

### Evidence

`Evidence` is a project-scoped grounding object that can be linked to one or more nodes.
Evidence should not be duplicated per node.
Instead, nodes reference shared evidence records.

Initial evidence kinds:

- `file_ref`
- `path_ref`
- `imported_material`
- `chat_excerpt`
- `external_link`

Evidence may point to a real file, an absolute directory, imported text, a selected chat span, or a remote resource.

### Session

`Session` is a multi-turn chat attached to a project and optionally anchored to a primary node.
A session should track:

- primary node
- selected scope
- provider and model metadata
- retrieved context references
- conversation status

Sessions are how an LLM works inside ThinkTree rather than beside it.

### Message

`Message` is one conversational turn inside a session.
Messages may later carry:

- content
- role
- citations to retrieved context
- tool calls
- spans that can become artifacts

### SessionArtifact

`SessionArtifact` is a chat-derived virtual object created from selected output or structured assistant results.
It is intentionally not a `Node` subtype.

This keeps early chat exploration lightweight while still allowing later promotion into:

- a real node
- an evidence record
- a patch input

Examples:

- a selected paragraph from an assistant answer
- a formula explanation
- a local summary candidate
- a proposed claim that is not yet accepted into the tree

### PatchProposal

`PatchProposal` is a reviewable structured update generated from chats, evidence ingestion, or imported materials.
It may operate on:

- nodes
- blocks
- graph edges
- evidence records
- node-evidence links

It must retain provenance back to the source session, artifact, or imported material.

### ChangeLog and Snapshot

ThinkTree needs both operation history and recoverable state.
The preferred history model is:

- append-only change log for meaningful actions
- a visible workspace history surface for browsing those actions
- snapshots for stable restore points and patch validation

Snapshots alone are not enough for auditability.
Logs alone are not enough for reliable recovery and comparison.

### ExportProfile

`ExportProfile` defines how a project or subset of a project should be exported.
It allows a user to choose:

- which subtree to include
- how deep to include descendants
- which evidence to keep
- whether to include session artifacts or chat history
- output packaging choices for migration or sharing

## Main Workflows

### 1. Read the project by tree depth or graph relations

The user should be able to:

- scan the high-level outline quickly
- open deeper nodes only when needed
- use graph relations to move laterally across related concepts

This is the core readability promise of the product.

### 2. Attach evidence to nodes

The user should be able to connect a node to real grounding material such as files, absolute paths, imported documents, or selected chat excerpts.

### 3. Start a chat from a node

The user should be able to create a session from a node so the conversation inherits a meaningful project anchor instead of starting from zero context.

### 4. Let the model retrieve more context as needed

A session may begin with node-local context, but the model should be able to retrieve additional information from:

- nearby tree nodes
- graph relations
- linked evidence
- selected project-wide context

This retrieval should be scoped and inspectable, not invisible magic. The same inspectability principle should carry into history, so users can see what changed and why.

### 5. Create a session artifact from selected output

A user should be able to highlight a sentence, paragraph, formula, or structured output from a chat response and create a `SessionArtifact`.

### 6. Promote an artifact into a node or convert it to evidence

Session artifacts are temporary by default.
When they become valuable, the user should be able to:

- promote them into a real node
- convert them into evidence
- keep them as provisional artifacts

### 7. Generate a patch proposal from new material

The user should be able to choose chat rounds, imported files, or other materials and ask the model to propose structured updates to the project.

### 8. Review, edit, accept, reject, or partially apply the patch

Patching should feel closer to reviewing a pull request than blindly rewriting notes.
Human review is mandatory for important structural changes.

### 9. Export a chosen portion of the project

The user should be able to export only the needed slice of the knowledge base for transfer, sharing, or archiving.

## Product Surfaces

### Workspace

The main workspace is a multi-panel environment with:

- project navigation
- graph and tree navigation
- editor or chat surface
- later review and evidence surfaces

The editor and chat surfaces should be able to share the same slot in the layout.
A node-oriented toggle between editing and chatting is preferred over splitting attention across unrelated panels.

### Graph Surface

The graph surface supports:

- visible tree structure
- semantic edges layered on top
- node dragging and layout persistence
- future relation tools and knowledge-graph expansion

### Chat Surface

The chat surface should:

- make the node anchor visible
- show retrieved context provenance
- support provider choice
- allow selected output to become a session artifact

### Review Surface

The review surface should show:

- model-proposed patch operations
- affected nodes, blocks, edges, and evidence
- human edits before final apply
- accept, reject, and partial-apply actions

### Supervision Surface

Supervision mode is a first-class product feature, not an afterthought.
It compares:

- model suggestion
- human final action

That provenance can later support evaluation, analytics, and optional training data pipelines.

## Provider Model

Provider support should be adapter-based.
The first abstraction layer should support:

- local Ollama
- OpenAI-compatible APIs

This keeps the session and patch pipeline independent from any single vendor.

The provider layer should capture:

- provider type
- base URL if applicable
- model name
- credentials or local runtime configuration
- streaming and tool capability flags

## Tooling and Agent Integration

ThinkTree should expose product-level capabilities that external agents can call through tools and skills.
These capabilities should eventually include:

- read tree
- read graph
- inspect node context
- search evidence
- create session artifact
- propose patch
- review and apply patch
- export package

This is the bridge between the ThinkTree UI and agentic workflows such as Codex- or Claude-driven maintenance.

## History and Provenance

Every important change should be attributable.
The product should preserve:

- who or what initiated the change
- which session or evidence source led to it
- what was proposed
- what was finally accepted

This provenance model is central to trust, debugging, and future automation.

## Platform Strategy

ThinkTree is web-first now because iteration speed matters.
The long-term product can evolve into a desktop or IDE shell once the core workflow is stable.

Web-first advantages today:

- faster product iteration
- simpler deployment
- easier collaboration on the UI model

Desktop or IDE advantages later:

- richer local file integration
- stronger keyboard-driven workflows
- background indexing and agent tasks
- a more natural home for project-scale knowledge work

## Current Product State

The current implementation already provides the initial foundation:

- project management
- a hybrid tree + graph workspace
- persisted graph layout
- semantic relations stored separately from the tree
- Markdown block editing with live preview
- local project save and load

The full evidence, session, patch, history, and tooling systems described here are the next layers on top of that foundation.

