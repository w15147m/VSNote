# Implementation Plan - AFFiNE / BlockSuite Integration for VSNote

Integrate **BlockSuite** (the open-source block-based editor engine by [AFFiNE](https.github.com/toeverything/AFFiNE)) into VSNote as a rich visual editor for `.md` and `.affine` notes, allowing users to seamlessly switch between block/canvas note-taking and raw Markdown code.

## User Review Required

> [!IMPORTANT]
> The AFFiNE BlockSuite editor will register as a Custom Editor inside VSNote. When opening `.md` files, users will have a toggle in the tab header to switch between **BlockSuite Visual Mode** and **Monaco Raw Code Mode**.

## Key Features

1. **Block-Based Note Editing**: Rich-text blocks, headings, callouts, tables, task lists, code blocks, and embedded media.
2. **Bidirectional Markdown Sync**: Edits in BlockSuite automatically convert to clean Markdown text on save, and raw Markdown changes reload into BlockSuite blocks.
3. **Canvas / Whiteboard Support**: Integration of BlockSuite canvas features for visual diagramming alongside notes.

## Proposed Changes

### Package Dependencies (`package.json`)

#### [MODIFY] [package.json](file:///home/pc/coding_Lab/personal/framework/nextJs/package.json)
- Add `@blocksuite/editor`, `@blocksuite/presets`, and `@blocksuite/store` packages.

---

### Custom Editor Webview (`src/vs/workbench/contrib/affine/`)

#### [NEW] [affineEditor.ts](file:///home/pc/coding_Lab/personal/framework/nextJs/src/vs/workbench/contrib/affine/browser/affineEditor.ts)
- Implement `AffineEditor` extending `EditorPane` or Webview Custom Editor.
- Embed BlockSuite editor instance bound to the active file model.

#### [NEW] [affineMarkdownSerializer.ts](file:///home/pc/coding_Lab/personal/framework/nextJs/src/vs/workbench/contrib/affine/browser/affineMarkdownSerializer.ts)
- Convert Markdown strings to BlockSuite Doc snapshots on load.
- Export BlockSuite Doc blocks back to standard Markdown text on save.

#### [NEW] [affine.contribution.ts](file:///home/pc/coding_Lab/personal/framework/nextJs/src/vs/workbench/contrib/affine/browser/affine.contribution.ts)
- Register `.md` and `.affine` custom editor input serializer and custom editor provider in VS Code workbench.

---

### Workbench Registration (`src/vs/workbench/workbench.common.main.ts`)

#### [MODIFY] [workbench.common.main.ts](file:///home/pc/coding_Lab/personal/framework/nextJs/src/vs/workbench/workbench.common.main.ts)
- Import `affine.contribution.js` so the AFFiNE editor is available across the workbench.

## Verification Plan

### Manual Verification
1. Open or create a `.md` or `.excalidraw` file in VSNote.
2. Verify the AFFiNE BlockSuite editor initializes with block controls (slash commands `/`, formatting bar).
3. Type notes using headings, checklists, and callouts, then save.
4. Switch to raw code view and verify clean Markdown output.
