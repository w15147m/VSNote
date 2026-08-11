<h1 align="center">VSNote</h1>

<p align="center">
  <strong>VSCode's workbench, without Electron.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Built_with-Tauri_2-FFC131?style=for-the-badge&logo=tauri&logoColor=white" alt="Built with Tauri">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="MIT License"></a>
</p>

<br>

<p align="center">
  <a href="#about">About</a> · <a href="#getting-started">Getting Started</a> · <a href="#how-its-built">How It's Built</a>
</p>

---

## About

VSNote is a lightweight code editor built using [Tauri](https://tauri.app/). It takes the core of the VSCode workbench and runs it using a Rust backend and your operating system's native webview. This allows for a fast, memory-efficient coding environment without the overhead of bundled Chromium.

---

## Getting Started

### Run in Development

To run the application in development mode with hot-reloading:

```bash
npm install
npm run tauri dev
```

### Build from Source

To build a production-ready application bundle:

```bash
npm install

# macOS / Linux
NODE_OPTIONS="--max-old-space-size=12288" npm run build

# Windows (PowerShell)
$env:NODE_OPTIONS="--max-old-space-size=12288"
npm run build

npx tauri build
```

The first build will take 5–10 minutes due to Rust compile times.

### Install the App

After you successfully run `npx tauri build`, Tauri will generate the desktop installer packages for your OS. You can find them in the following output directories:

- **macOS:** `src-tauri/target/release/bundle/dmg/` or `macos/`
- **Windows:** `src-tauri/target/release/bundle/msi/` or `nsis/`
- **Linux:** `src-tauri/target/release/bundle/deb/` or `appimage/`

Simply open the generated `.dmg`, `.msi`, `.deb`, or `.AppImage` file to install **VSNote** directly onto your system!

---

## How It's Built

VSNote maps VSCode's Electron architecture onto Tauri layer by layer:

| VSCode (Electron) | VSNote (Tauri) |
|---|---|
| Electron main process | Tauri Rust backend |
| `BrowserWindow` | `WebviewWindow` |
| `ipcMain` / `ipcRenderer` | `invoke()` + Tauri events |
| Node.js `fs`, `pty`, etc. | Rust commands (`std::fs`, `portable-pty`) |
| Menu / Dialog / Clipboard | Tauri plugins |
| Renderer (DOM + TypeScript) | Same — runs in native webview |

### Tech Stack

| Layer | Technology |
|---|---|
| Frontend | TypeScript, Vite 6, Monaco Editor |
| Terminal UI | xterm.js + WebGL renderer |
| Syntax / Themes | vscode-textmate, vscode-oniguruma (WASM) |
| Backend | Rust, Tauri 2 |
| Terminal | portable-pty (Rust) |
| Storage | SQLite via rusqlite |

---

## License

MIT — VSNote is a port of [Visual Studio Code (Code - OSS)](https://github.com/microsoft/vscode), which is also MIT licensed. See [LICENSE](./LICENSE) for details.
