# ThinkTree

ThinkTree is a web-first knowledge workspace for projects that need both hierarchy and semantic connections.
It combines a readable tree, a draggable graph, Markdown blocks, and a long-term roadmap toward node-attached chat, evidence, patch review, and human-in-the-loop knowledge maintenance.

## Product Direction

ThinkTree is being designed as a human-and-LLM maintained knowledge IDE:

- Tree structure keeps the project readable for people.
- Graph relations capture semantic links without breaking the outline.
- Evidence will ground nodes in real files, paths, chat excerpts, and imported materials.
- Node-attached chat will let an agent retrieve context, reason over the project, and propose structured updates.
- Patch review will keep humans in control of what actually changes.

The current product surface is web-first. The architecture and roadmap intentionally leave room for a future desktop or IDE shell.

## Available Now

The current repository already includes a working Phase 1 foundation:

- Next.js 14 App Router + TypeScript + Tailwind CSS
- Prisma + SQLite persistence
- Project creation, rename, delete, import, and export
- Hybrid tree + graph workspace
- Tree nodes with parent-child structure stored through `parentId`
- Semantic graph edges stored separately from the tree
- Draggable graph nodes with persisted coordinates
- Folder-style outline index that stays in sync with graph selection
- Markdown block editing with live preview
- Math rendering in preview with `$...$`, `$$...$$`, `\(...\)`, and `\[...\]`
- Resizable `projects / graph / editor` panels
- Resizable `source / preview` split inside block editing
- Local `.thinktree.json` save and load for project transfer

## Planned Next

The next headline roadmap phase is node-attached chat:

- multi-turn chat sessions anchored to a node
- adapter-based provider support for local Ollama and OpenAI-compatible APIs
- scoped context retrieval across tree, graph, and later evidence
- chat-derived session artifacts that can later become evidence or real nodes

After that, the roadmap expands toward:

- a full evidence layer
- AI patch proposal and human review
- history, snapshots, and selective export
- external tools and skills for agentic maintenance
- a future desktop or IDE packaging path

## Repository Shape

Important areas in the current app:

- `app/` for the Next.js app router and API routes
- `components/workspace-shell.tsx` for the main three-panel workspace
- `components/workspace/graph-canvas.tsx` for the custom graph rendering and interaction layer
- `prisma/schema.prisma` for the current persisted project, node, block, and graph-edge models

Current API surfaces include:

- `/api/projects`
- `/api/projects/:id`
- `/api/projects/:id/tree`
- `/api/projects/import`
- `/api/nodes`
- `/api/nodes/:id`
- `/api/blocks`
- `/api/blocks/:id`
- `/api/graph-edges`
- `/api/graph-edges/:id`

## Quick Start

1. Install dependencies:

```bash
npm install
```

If PowerShell blocks `npm.ps1`, use:

```bash
npm.cmd install
```

2. Create the environment file:

```bash
Copy-Item .env.example .env
```

3. Generate the Prisma client and create the SQLite schema:

```bash
npm.cmd run db:generate
npm.cmd run db:push
```

4. Start the development server:

```bash
npm.cmd run dev
```

## Data Model Today

The current persisted foundation is intentionally simple:

- `Project`
- `Node`
- `Block`
- `GraphEdge`

The tree remains canonical through `Node.parentId`.
Semantic relations are modeled separately through `GraphEdge`, which allows the product to grow into a richer knowledge graph without losing the readability of the outline.

## Documentation

- [`product-spec.md`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/product-spec.md) describes the intended product model and future workflows.
- [`implementation-plan.md`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/implementation-plan.md) turns that direction into a dependency-ordered delivery roadmap.
- [`docs/phase2a-api-reference.md`](/D:/new_windows/PhD/winter2026/AIproduct/ThinkTree/docs/phase2a-api-reference.md) documents the current evidence and tooling API surface that future UI and agent work should build on.

## Current Notes

- This repository already supports local project export and import using `.thinktree.json`.
- The graph currently supports hierarchical and semantic relations, but not the full future evidence and chat system yet.
- The documentation is written to be honest about what exists now versus what is still planned.
