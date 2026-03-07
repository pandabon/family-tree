# Family Tree

> A VS Code extension that visualises JSON files as interactive node-graph tree diagrams.

**⚠️ Note: This project is LLM-generated and lightly tweaked for the purpose of AST visualisation in a compiler project. Things may be buggy. Known issues listed below.**

---

## Features

### Tree View
- Interactive tree diagram rendered with D3.js inside a VS Code Webview
- Click nodes to collapse / expand subtrees
- Collapse All / Expand All
- Vertical and horizontal layout modes
- Smooth zoom & pan with keyboard-friendly reset
- Dark, light, and auto (follows VS Code theme) colour modes
- Export to PNG, JPG, or SVG with white, dark, or transparent backgrounds
- Auto-syncs on file save; manual ↺ Sync button in the toolbar for on-demand refresh

### JSON Diff
- Diff any two JSON files side-by-side as a colour-coded tree (added / removed / changed nodes)
- **Command pair diff** — run two shell commands, parse their JSON output, and diff the results; useful for comparing tool output across git revisions, environments, etc.
- Configure command pairs via the `jsonTree.commandPairs` setting (supports `${file}` and `${workspaceFolder}` substitution, `pre` sourcing scripts, and a custom `shell`)

## Usage

### Tree View

Open any `.json` or `.jsonc` file, then either:

- Click the **`⟨/⟩`** icon in the editor title bar, or
- Right-click the file in the Explorer and choose **JSON Tree: Show Tree View**

### JSON Diff

- **File diff**: Run **JSON Tree: Diff JSON Files…** from the Command Palette or the editor title bar (⊞ icon). Pick a left (base) and right (changed) file from the quick-pick list.
- **Command pair diff**: Run **JSON Tree: Diff Command Pair…** from the Command Palette or Explorer context menu. Requires at least one entry in `jsonTree.commandPairs`.

#### Example `jsonTree.commandPairs` entry

```jsonc
// .vscode/settings.json
{
  "jsonTree.commandPairs": [
    {
      "name": "main vs branch",
      "left":  "git show main:${file}",
      "right": "cat ${file}",
      "fileGlob": "**/*.json"
    }
  ]
}
```

## CS164 — Diffing `chs` vs `chref`

Add this to `.vscode/settings.json` in your ChocoPy project (requires `chocopy-ref.jar` and a built `target/assignment.jar`):

```jsonc
// .vscode/settings.json
{
  "jsonTree.commandPairs": [
    {
      "name": "chs vs chref",
      "left":  "java -cp 'chocopy-ref.jar:target/assignment.jar' chocopy.ChocoPy --pass=r ${file} | tail -n +2",
      "right": "java -cp 'chocopy-ref.jar:target/assignment.jar' chocopy.ChocoPy --pass=s ${file} | tail -n +2",
      "fileGlob": "**/*.py"
    }
  ]
}
```

Then right-click any `.py` test file in the Explorer → **JSON Tree: Diff Command Pair…** (or Cmd+Shift+P → same). Opens a colour-coded tree showing every difference between the reference AST and your implementation's AST.

---

## Known Issues

- **Export function is currently broken** — the ⬇ Export dropdown generates files but output may be incomplete or incorrectly rendered.
- **Recenter / Reset view is currently broken** — the ⌖ Reset button may not reliably return the viewport to the original fit-to-screen position.
- General roughness is expected; this is a tooling aid, not a production extension.

## Tech Stack

| Layer | Technology |
|---|---|
| Extension host | TypeScript + VS Code API |
| Renderer | D3.js v7 (tree-shaked) in a VS Code Webview |
| Build | Webpack 5 (three entries: extension, tree webview, diff webview) |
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
