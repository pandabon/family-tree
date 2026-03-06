import * as vscode from 'vscode';
import * as path from 'path';

// ── Types shared with the webview ────────────────────────────────────────────

export interface JsonHierarchyDatum {
  name: string;
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
  value?: string; // display value for leaf / container count
  children?: JsonHierarchyDatum[];
}

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

// ── Constants ────────────────────────────────────────────────────────────────

const VIEW_TYPE = 'jsonTreeView';
const MAX_ARRAY_ITEMS = 1000;
const DEBOUNCE_MS = 300;

// ── Panel ────────────────────────────────────────────────────────────────────

export class JsonTreePanel {
  /** One panel per file URI */
  private static readonly _panels = new Map<string, JsonTreePanel>();

  private readonly _panel: vscode.WebviewPanel;
  private readonly _uri: vscode.Uri;
  private _debounceTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly _disposables: vscode.Disposable[] = [];

  // ── Factory ────────────────────────────────────────────────────────────────

  static async createOrShow(
    context: vscode.ExtensionContext,
    uri: vscode.Uri,
  ): Promise<void> {
    const key = uri.toString();

    if (JsonTreePanel._panels.has(key)) {
      JsonTreePanel._panels.get(key)!._panel.reveal();
      return;
    }

    const fileName = path.basename(uri.fsPath);

    const panel = vscode.window.createWebviewPanel(
      VIEW_TYPE,
      `JSON Tree — ${fileName}`,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(context.extensionUri, 'dist'),
        ],
      },
    );

    const instance = new JsonTreePanel(panel, uri, context);
    JsonTreePanel._panels.set(key, instance);
  }

  // ── Constructor ────────────────────────────────────────────────────────────

  private constructor(
    panel: vscode.WebviewPanel,
    uri: vscode.Uri,
    context: vscode.ExtensionContext,
  ) {
    this._panel = panel;
    this._uri = uri;

    // Set HTML immediately
    this._panel.webview.html = this._buildHtml(context);

    // Wait for webview to signal ready, then send data
    this._disposables.push(
      this._panel.webview.onDidReceiveMessage((msg: { type: string }) => {
        if (msg.type === 'ready') {
          this._sendData();
        }
      }),
    );

    // Live-update on document change (debounced)
    this._disposables.push(
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() === this._uri.toString()) {
          this._scheduleUpdate();
        }
      }),
    );

    // Clean up on panel close
    this._panel.onDidDispose(
      () => this._dispose(),
      null,
      this._disposables,
    );
  }

  // ── Data ───────────────────────────────────────────────────────────────────

  private _scheduleUpdate(): void {
    if (this._debounceTimer !== undefined) clearTimeout(this._debounceTimer);
    this._debounceTimer = setTimeout(() => this._sendData(), DEBOUNCE_MS);
  }

  private async _sendData(): Promise<void> {
    let text: string;
    try {
      const bytes = await vscode.workspace.fs.readFile(this._uri);
      text = Buffer.from(bytes).toString('utf8');
    } catch {
      // File may have been deleted or is unsaved — try active document
      const doc = vscode.workspace.textDocuments.find(
        (d) => d.uri.toString() === this._uri.toString(),
      );
      if (!doc) return;
      text = doc.getText();
    }

    let parsed: JsonValue;
    try {
      parsed = JSON.parse(text) as JsonValue;
    } catch (err) {
      vscode.window.showErrorMessage(
        `JSON Tree: Parse error — ${(err as Error).message}`,
      );
      return;
    }

    const data = buildHierarchy(parsed, path.basename(this._uri.fsPath));
    void this._panel.webview.postMessage({ type: 'render', data });
  }

  // ── HTML ───────────────────────────────────────────────────────────────────

  private _buildHtml(context: vscode.ExtensionContext): string {
    const webviewUri = this._panel.webview.asWebviewUri(
      vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview.js'),
    );
    const csp = this._panel.webview.cspSource;

    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; script-src ${csp}; style-src 'unsafe-inline'; img-src data:;" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>JSON Tree</title>
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; }
    body { background: var(--vscode-editor-background); }
  </style>
</head>
<body>
  <script src="${webviewUri}"></script>
</body>
</html>`;
  }

  // ── Dispose ────────────────────────────────────────────────────────────────

  private _dispose(): void {
    JsonTreePanel._panels.delete(this._uri.toString());
    if (this._debounceTimer !== undefined) clearTimeout(this._debounceTimer);
    for (const d of this._disposables) d.dispose();
  }
}

// ── JSON → Hierarchy ─────────────────────────────────────────────────────────

function buildHierarchy(
  value: JsonValue,
  name: string,
  depth = 0,
): JsonHierarchyDatum {
  // Guard against runaway recursion
  if (depth > 50) {
    return { name, type: 'string', value: '[max depth]' };
  }

  if (value === null) {
    return { name, type: 'null', value: 'null' };
  }

  if (typeof value !== 'object') {
    const type = typeof value as 'string' | 'number' | 'boolean';
    return {
      name,
      type,
      value: type === 'string' ? `"${value}"` : String(value),
    };
  }

  if (Array.isArray(value)) {
    const visible = value.slice(0, MAX_ARRAY_ITEMS);
    const children: JsonHierarchyDatum[] = visible.map((v, i) =>
      buildHierarchy(v, `[${i}]`, depth + 1),
    );
    if (value.length > MAX_ARRAY_ITEMS) {
      children.push({
        name: `… ${value.length - MAX_ARRAY_ITEMS} more`,
        type: 'null',
        value: `(showing first ${MAX_ARRAY_ITEMS})`,
      });
    }
    return { name, type: 'array', value: `[${value.length}]`, children };
  }

  // Plain object
  const entries = Object.entries(value as { [k: string]: JsonValue });
  const children = entries.map(([k, v]) => buildHierarchy(v, k, depth + 1));
  return { name, type: 'object', value: `{${entries.length}}`, children };
}
