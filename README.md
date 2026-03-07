# Family Tree

> A VS Code extension that visualises JSON files as interactive node-graph tree diagrams.

**⚠️ Note: This project is LLM-generated and lightly tweaked for the purpose of AST visualisation in a compiler project. Things may be buggy. Known issues listed below.**

---

## Features

- Interactive tree diagram rendered with D3.js inside a VS Code Webview
- Click nodes to collapse / expand subtrees
- Collapse All / Expand All
- Vertical and horizontal layout modes
- Smooth zoom & pan with keyboard-friendly reset
- Dark, light, and auto (follows VS Code theme) colour modes
- Export to PNG, JPG, or SVG with white, dark, or transparent backgrounds
- Auto-syncs on file save; manual ↺ Sync button in the toolbar for on-demand refresh

## Usage

Open any `.json` or `.jsonc` file, then either:

- Click the **`⟨/⟩`** icon in the editor title bar, or
- Right-click the file in the Explorer and choose **JSON Tree: Show Tree View**

## Known Issues

- **Export function is currently broken** — the ⬇ Export dropdown generates files but output may be incomplete or incorrectly rendered.
- **Recenter / Reset view is currently broken** — the ⌖ Reset button may not reliably return the viewport to the original fit-to-screen position.
- General roughness is expected; this is a tooling aid, not a production extension.

## Tech Stack

| Layer | Technology |
|---|---|
| Extension host | TypeScript + VS Code API |
| Renderer | D3.js v7 (tree-shaked) in a VS Code Webview |
| Build | Webpack 5 (dual entry: extension + webview) |
| Node | 22 (via nvm) |

## Development

```bash
nvm use          # Node 22
npm install
npm run build    # production build
npm run watch    # incremental watch build

# Package as .vsix for local install
npm run package
code --install-extension json-tree-view-0.2.0.vsix
```

Press `F5` in VS Code to launch an Extension Development Host for debugging.

---

*LLM-generated with [Claude](https://claude.ai). Use at your own risk.*
