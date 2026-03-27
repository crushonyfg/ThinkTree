# ThinkTree Project Storage

This document explains where ThinkTree currently stores project data, what is portable today, and what still needs a later folder-based packaging phase.

## Canonical Storage Today

ThinkTree is currently app-managed, not folder-managed.
The canonical data sources are:

- SQLite database configured through `DATABASE_URL`
- project-local managed evidence files under a ThinkTree storage root
- optional `.thinktree.json` export files for transfer

By default in this repository:

- database URL: `file:./dev.db`
- effective SQLite file location: [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\dev.db](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\dev.db)

## Managed Evidence Storage

Managed evidence files are stored under:

- relative root: `.thinktree-data`
- project evidence root: `.thinktree-data/projects/<projectId>/evidence/`
- per-evidence directory: `.thinktree-data/projects/<projectId>/evidence/<evidenceId>/`

This behavior is implemented in [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\evidence-storage.ts](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\lib\evidence-storage.ts).

Why this exists:

- imported files become stable app-managed evidence
- later tools and agents can resolve them reliably
- one evidence record can be linked to many nodes without being duplicated into node folders
- future package export can include them cleanly

## What `Load Project` Means Today

Current UI import/export is JSON-based, not folder-based.

### Export

The workspace exports a `.thinktree.json` file that currently includes:

- project title
- tree structure
- node positions and display settings
- blocks
- graph edges

Current export does not yet package:

- managed evidence files
- patch history
- sessions
- artifacts

### Import

The workspace can load a `.json` or `.thinktree.json` file and rebuild:

- nodes
- blocks
- graph edges

Current import is implemented in [D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\app\api\projects\import\route.ts](D:\new_windows\PhD\winter2026\AIproduct\ThinkTree\app\api\projects\import\route.ts).

Current import does not yet support selecting a folder as the canonical project container.

## External Paths vs Managed Files

ThinkTree currently supports two broad evidence styles:

### Managed evidence

- file is copied into ThinkTree-controlled storage
- most reliable for later retrieval
- best choice when an agent will need to read the evidence again later
- best fit for future portable package export

### Linked evidence

- record stores `sourcePath` or `sourceUrl`
- useful for large external resources or references you do not want copied
- less portable
- should be treated as a reference, not as guaranteed stable managed content

## Recommended Product Direction

The current app-managed approach is correct for now because it keeps the product stable while the data model is still evolving.

The next storage milestone should be:

1. package export that includes managed evidence
2. import of that package into another ThinkTree instance
3. later, optional folder-backed project mode with a project manifest and app-managed subdirectories

A likely future folder-backed shape would look like:

```text
ThinkTreeProject/
  manifest.json
  project.sqlite
  evidence/
    <evidenceId>/
      original.ext
      extracted.txt
      meta.json
```

That future model would be better for:

- desktop or IDE packaging
- explicit project directories
- zip export and migration
- collaboration around a portable knowledge repository

## Current Answer to "Can I choose a project folder today?"

Not yet.

Today:

- the database location is controlled through `DATABASE_URL`
- managed evidence goes under `.thinktree-data`
- project import/export is JSON-based
- folder-based project loading is not implemented yet

If we implement folder-backed projects later, the right design is to make it a first-class project storage mode, not just a one-off file picker.
