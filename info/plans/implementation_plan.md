# Implementation Plan - Native Rust Project Dashboard for VSNote

Build a built-in **Project Dashboard / Speed-Dial** feature into VSNote powered by Rust backend storage. This will provide users with a visual project grid to pin, organize, group, color-code, and launch their workspaces/folders directly from the home screen or empty window without relying on third-party desktop extensions.

## User Review Required

> [!IMPORTANT]
> The Project Dashboard will replace or enhance the default empty workspace screen so that launching VSNote without a folder immediately opens a speed-dial dashboard of pinned & recent projects.

## Proposed Changes

### Rust Backend (`src-tauri/src/commands/`)

#### [NEW] [dashboard.rs](file:///home/pc/coding_Lab/personal/framework/nextJs/src-tauri/src/commands/dashboard.rs)
- Implement Rust data structures for `ProjectGroup`, `DashboardProject` (name, path, color, icon, group, last_opened, pinned).
- Provide Tauri IPC commands:
  - `sidex_dashboard_get_projects`: Fetch all saved project groups and items from Rust storage (`SQLite`/JSON storage DB).
  - `sidex_dashboard_add_project`: Add or pin a workspace folder with optional custom group, color, and title.
  - `sidex_dashboard_remove_project`: Remove a project from dashboard.
  - `sidex_dashboard_update_project`: Update colors/groups/labels.

#### [MODIFY] [lib.rs](file:///home/pc/coding_Lab/personal/framework/nextJs/src-tauri/src/lib.rs)
- Register `dashboard` commands in Tauri invoke handler registry.

---

### Frontend Bridge (`src/vs/platform/sidex/`)

#### [NEW] [sidexDashboardService.ts](file:///home/pc/coding_Lab/personal/framework/nextJs/src/vs/platform/sidex/common/sidexDashboardService.ts)
- Create TypeScript wrapper for calling Rust dashboard Tauri commands.

---

### Frontend Dashboard View (`src/vs/workbench/browser/parts/`)

#### [NEW] [dashboardEditor.ts](file:///home/pc/coding_Lab/personal/framework/nextJs/src/vs/workbench/browser/parts/dashboard/dashboardEditor.ts)
- Create a visual Speed-Dial Dashboard view component rendered as a welcome/home tab.
- Display cards with project names, paths, color badges, and quick-open click handlers.
- Allow adding new project folders, drag/drop or pin existing folders, and grouping into categories (e.g., "Private Projects", "Work", "Notes").

#### [MODIFY] [main.ts](file:///home/pc/coding_Lab/personal/framework/nextJs/src/main.ts)
- Show the Project Dashboard by default when VSNote starts without a folder parameter.

## Verification Plan

### Manual Verification
1. Launch `npm run tauri dev` or compiled app with no folder open.
2. Verify the new Project Dashboard speed-dial screen renders with project cards.
3. Test pinning a folder, editing card colors, creating groups, and clicking a project card to open it immediately.
