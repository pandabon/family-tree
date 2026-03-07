import * as vscode from 'vscode';
import * as path from 'path';
import * as os from 'os';
import { exec } from 'child_process';
import { JsonTreePanel } from './JsonTreePanel';
import { JsonDiffPanel } from './JsonDiffPanel';
import { buildDiffHierarchy } from './diffUtils';

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

interface CommandPairConfig {
  /** Label shown in the quick pick */
  name: string;
  /** Shell command for the left side. Use ${file} for the selected file path. */
  left: string;
  /** Shell command for the right side. Use ${file} for the selected file path. */
  right: string;
  /** Glob to filter files in the picker. Defaults to **\/* */
  fileGlob?: string;
  /** Command prepended before each main command, e.g. ". ./env.sh". */
  pre?: string;
  /** Shell executable to use, e.g. "/bin/zsh". Defaults to system /bin/sh. */
  shell?: string;
}

export function activate(context: vscode.ExtensionContext): void {

  // ── Show tree view ─────────────────────────────────────────────────────────

  context.subscriptions.push(
    vscode.commands.registerCommand(
      'jsonTree.openView',
      async (uri?: vscode.Uri) => {
        let targetUri = uri;
        if (!targetUri) {
          const editor = vscode.window.activeTextEditor;
          if (!editor) {
            vscode.window.showWarningMessage('JSON Tree: No active JSON file.');
            return;
          }
          targetUri = editor.document.uri;
        }
        await JsonTreePanel.createOrShow(context, targetUri);
      },
    ),
  );

  // ── Diff files ─────────────────────────────────────────────────────────────

  context.subscriptions.push(
    vscode.commands.registerCommand(
      'jsonTree.diffFiles',
      async () => {
        const allUris = await collectJsonUris();

        if (allUris.length === 0) {
          vscode.window.showWarningMessage(
            'JSON Tree: Open at least one JSON file, or open a workspace containing JSON files.',
          );
          return;
        }

        interface JsonItem extends vscode.QuickPickItem {
          uri: vscode.Uri;
        }

        const toItems = (exclude?: vscode.Uri): JsonItem[] =>
          allUris
            .filter((u) => u.toString() !== exclude?.toString())
            .map((u) => ({
              label:       path.basename(u.fsPath),
              description: vscode.workspace.asRelativePath(u, true),
              uri:         u,
            }))
            .sort((a, b) => a.label.localeCompare(b.label));

        const leftItem = await vscode.window.showQuickPick<JsonItem>(toItems(), {
          title: 'JSON Diff — Step 1 of 2: Pick the LEFT (base) file',
          placeHolder: 'Type to filter…',
          matchOnDescription: true,
        });
        if (!leftItem) return;

        const rightItem = await vscode.window.showQuickPick<JsonItem>(toItems(leftItem.uri), {
          title: 'JSON Diff — Step 2 of 2: Pick the RIGHT (changed) file',
          placeHolder: 'Type to filter…',
          matchOnDescription: true,
        });
        if (!rightItem) return;

        await JsonDiffPanel.createOrShow(context, leftItem.uri, rightItem.uri);
      },
    ),
  );

  // ── Diff from configured command pair ──────────────────────────────────────

  context.subscriptions.push(
    vscode.commands.registerCommand(
      'jsonTree.diffCommandPair',
      async (uri?: vscode.Uri) => {
        // 1. Read configured pairs from settings
        const pairs = vscode.workspace
          .getConfiguration('jsonTree')
          .get<CommandPairConfig[]>('commandPairs', []);

        if (pairs.length === 0) {
          const action = await vscode.window.showWarningMessage(
            'JSON Tree: No command pairs configured.',
            'Open Settings',
          );
          if (action === 'Open Settings') {
            await vscode.commands.executeCommand(
              'workbench.action.openSettings',
              'jsonTree.commandPairs',
            );
          }
          return;
        }

        // 2. Pick which pair (skip picker when only one configured)
        let pair: CommandPairConfig;
        if (pairs.length === 1) {
          pair = pairs[0];
        } else {
          interface PairItem extends vscode.QuickPickItem { pair: CommandPairConfig; }
          const picked = await vscode.window.showQuickPick<PairItem>(
            pairs.map((p) => ({
              label:       p.name,
              description: `${p.left}  ↔  ${p.right}`,
              pair:        p,
            })),
            { title: 'JSON Diff — Select command pair', placeHolder: 'Type to filter…' },
          );
          if (!picked) return;
          pair = picked.pair;
        }

        // 3. Resolve the input file
        //    - If invoked from explorer/editor context menu: uri is already set
        //    - Otherwise: show a file picker limited to the configured glob
        const fileUri = uri ?? await pickFile(pair.fileGlob ?? '**/*');
        if (!fileUri) return;

        const filePath = fileUri.fsPath;
        const fileName = path.basename(filePath);
        const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? os.homedir();

        // Single-quote paths so spaces (e.g. iCloud "Mobile Documents") are
        // preserved as one shell word: 'path with space'/env.sh is valid shell.
        const sq = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;
        const substitute = (s: string) =>
          s.replace(/\$\{file\}/g, sq(filePath))
           .replace(/\$\{workspaceFolder\}/g, sq(cwd));
        const prefix   = pair.pre ? `${substitute(pair.pre)} && ` : '';
        const leftCmd  = prefix + substitute(pair.left);
        const rightCmd = prefix + substitute(pair.right);

        // 4. Run both commands in parallel
        let leftOut  = '';
        let rightOut = '';
        try {
          await vscode.window.withProgress(
            {
              location: vscode.ProgressLocation.Notification,
              title:    `JSON Diff: Running "${pair.name}" on ${fileName}…`,
              cancellable: false,
            },
            async () => {
              // Default to /bin/bash when `pre` is used — /bin/sh often
              // can't source modern env scripts or handle bashisms.
              const shell = pair.shell ?? (pair.pre ? '/bin/bash' : undefined);
              [leftOut, rightOut] = await Promise.all([
                runShell(leftCmd, cwd, shell),
                runShell(rightCmd, cwd, shell),
              ]);
            },
          );
        } catch (err) {
          vscode.window.showErrorMessage(
            `JSON Diff: Command failed — ${(err as Error).message}`,
          );
          return;
        }

        // 5. Parse and diff
        let left: JsonValue;
        let right: JsonValue;
        try {
          left  = JSON.parse(leftOut);
          right = JSON.parse(rightOut);
        } catch (err) {
          vscode.window.showErrorMessage(
            `JSON Diff: Command output is not valid JSON — ${(err as Error).message}`,
          );
          return;
        }

        const title = `JSON Diff — ${pair.name}: ${fileName}`;
        const data  = buildDiffHierarchy(left, right, title);

        // Stable key: same pair + same file → replaces the old panel
        JsonDiffPanel.createFromData(context, data, title, `cmd:${pair.name}:${filePath}`);
      },
    ),
  );
}

export function deactivate(): void {
  // panels dispose themselves via onDidDispose
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Show a quick pick for any file in the workspace matching `glob`.
 * The active editor's file is offered first (highlighted).
 */
async function pickFile(glob: string): Promise<vscode.Uri | undefined> {
  const seen   = new Set<string>();
  const uris: vscode.Uri[] = [];

  const active = vscode.window.activeTextEditor?.document.uri;
  if (active?.scheme === 'file') {
    seen.add(active.toString());
    uris.push(active);
  }

  if (vscode.workspace.workspaceFolders?.length) {
    const wsUris = await vscode.workspace.findFiles(glob, '**/node_modules/**');
    for (const u of wsUris) {
      if (!seen.has(u.toString())) {
        seen.add(u.toString());
        uris.push(u);
      }
    }
  }

  if (uris.length === 0) {
    vscode.window.showWarningMessage(
      'JSON Tree: No matching files found. Open a file or workspace first.',
    );
    return undefined;
  }

  if (uris.length === 1) return uris[0];

  interface FileItem extends vscode.QuickPickItem { uri: vscode.Uri; }
  const picked = await vscode.window.showQuickPick<FileItem>(
    uris.map((u) => {
      const isActive = u.toString() === active?.toString();
      return {
        label:       path.basename(u.fsPath),
        description: (isActive ? '(active editor) ' : '') +
                     vscode.workspace.asRelativePath(u, true),
        uri:         u,
      };
    }),
    {
      title:              'JSON Diff — Select input file',
      placeHolder:        'Type to filter…',
      matchOnDescription: true,
    },
  );

  return picked?.uri;
}

/**
 * Collect JSON file URIs from open documents + workspace findFiles.
 * Always works, even when no workspace is open.
 */
async function collectJsonUris(): Promise<vscode.Uri[]> {
  const seen = new Set<string>();
  const uris: vscode.Uri[] = [];

  for (const doc of vscode.workspace.textDocuments) {
    if (doc.uri.scheme === 'file' && /\.(json|jsonc)$/i.test(doc.fileName)) {
      seen.add(doc.uri.toString());
      uris.push(doc.uri);
    }
  }

  if (vscode.workspace.workspaceFolders?.length) {
    const wsUris = await vscode.workspace.findFiles(
      '**/*.{json,jsonc}',
      '**/node_modules/**',
    );
    for (const u of wsUris) {
      if (!seen.has(u.toString())) {
        seen.add(u.toString());
        uris.push(u);
      }
    }
  }

  return uris;
}

function runShell(cmd: string, cwd: string, shell?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    exec(cmd, { cwd, shell, maxBuffer: 50 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(stderr.trim() || err.message));
      else resolve(stdout);
    });
  });
}
