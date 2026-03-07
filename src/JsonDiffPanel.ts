import * as vscode from 'vscode';
import * as path from 'path';
import { buildDiffHierarchy } from './diffUtils';
import type { DiffHierarchyDatum } from './types';

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

const VIEW_TYPE = 'jsonDiffView';

export class JsonDiffPanel {
  private static readonly _panels = new Map<string, JsonDiffPanel>();

  private readonly _panel: vscode.WebviewPanel;
  private readonly _sendPayload: () => Promise<void>;
  private readonly _disposeKey: string;
  private readonly _disposables: vscode.Disposable[] = [];

  // ── Factory ────────────────────────────────────────────────────────────────

  static async createOrShow(
    context: vscode.ExtensionContext,
    leftUri: vscode.Uri,
    rightUri: vscode.Uri,
  ): Promise<void> {
    const key = `${leftUri.toString()}|${rightUri.toString()}`;

    if (JsonDiffPanel._panels.has(key)) {
      JsonDiffPanel._panels.get(key)!._panel.reveal();
      return;
    }

    const leftName  = path.basename(leftUri.fsPath);
    const rightName = path.basename(rightUri.fsPath);
    const title     = `JSON Diff — ${leftName} ↔ ${rightName}`;

    const panel = vscode.window.createWebviewPanel(
      VIEW_TYPE,
      title,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist')],
      },
    );

    const sendPayload = async () => {
      let left: JsonValue;
      let right: JsonValue;
      try {
        [left, right] = await Promise.all([
          readJson(leftUri),
          readJson(rightUri),
        ]);
      } catch (err) {
        vscode.window.showErrorMessage(`JSON Diff: ${(err as Error).message}`);
        return;
      }
      const data = buildDiffHierarchy(left, right, `${leftName} ↔ ${rightName}`);
      void panel.webview.postMessage({ type: 'renderDiff', data });
    };

    const instance = new JsonDiffPanel(panel, sendPayload, key, context);
    JsonDiffPanel._panels.set(key, instance);
  }

  // ── Factory: pre-computed diff (command output, etc.) ─────────────────────

  static createFromData(
    context: vscode.ExtensionContext,
    data: DiffHierarchyDatum,
    title: string,
    /** Stable key — same key replaces the old panel so re-runs stay in one tab */
    key: string,
  ): void {
    // Replace existing panel with fresh data rather than stacking panels
    const existing = JsonDiffPanel._panels.get(key);
    if (existing) {
      existing._panel.dispose();
      JsonDiffPanel._panels.delete(key);
    }

    const panel = vscode.window.createWebviewPanel(
      VIEW_TYPE,
      title,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist')],
      },
    );

    const sendPayload = async () => {
      void panel.webview.postMessage({ type: 'renderDiff', data });
    };

    const instance = new JsonDiffPanel(panel, sendPayload, key, context);
    JsonDiffPanel._panels.set(key, instance);
  }

  // ── Constructor ────────────────────────────────────────────────────────────

  private constructor(
    panel: vscode.WebviewPanel,
    sendPayload: () => Promise<void>,
    disposeKey: string,
    context: vscode.ExtensionContext,
  ) {
    this._panel       = panel;
    this._sendPayload = sendPayload;
    this._disposeKey  = disposeKey;

    this._panel.webview.html = buildHtml(
      this._panel.webview.asWebviewUri(
        vscode.Uri.joinPath(context.extensionUri, 'dist', 'diff-webview.js'),
      ),
      this._panel.webview.cspSource,
    );

    this._disposables.push(
      this._panel.webview.onDidReceiveMessage((msg: { type: string }) => {
        if (msg.type === 'ready' || msg.type === 'sync') {
          void this._sendPayload();
        }
      }),
    );

    this._panel.onDidDispose(() => this._dispose(), null, this._disposables);
  }

  // ── Dispose ────────────────────────────────────────────────────────────────

  private _dispose(): void {
    JsonDiffPanel._panels.delete(this._disposeKey);
    for (const d of this._disposables) d.dispose();
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function readJson(uri: vscode.Uri): Promise<JsonValue> {
  let text: string;
  try {
    const bytes = await vscode.workspace.fs.readFile(uri);
    text = Buffer.from(bytes).toString('utf8');
  } catch {
    const doc = vscode.workspace.textDocuments.find(
      (d) => d.uri.toString() === uri.toString(),
    );
    if (!doc) throw new Error(`Cannot read ${path.basename(uri.fsPath)}`);
    text = doc.getText();
  }
  return JSON.parse(text) as JsonValue;
}

function buildHtml(webviewUri: vscode.Uri, csp: string): string {
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; script-src ${csp}; style-src 'unsafe-inline'; img-src data:;" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>JSON Diff</title>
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
