import * as vscode from 'vscode';
import { JsonTreePanel } from './JsonTreePanel';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'jsonTree.openView',
      async (uri?: vscode.Uri) => {
        let targetUri = uri;

        if (!targetUri) {
          const editor = vscode.window.activeTextEditor;
          if (!editor) {
            vscode.window.showWarningMessage(
              'JSON Tree: No active JSON file.',
            );
            return;
          }
          targetUri = editor.document.uri;
        }

        await JsonTreePanel.createOrShow(context, targetUri);
      },
    ),
  );
}

export function deactivate(): void {
  // panels dispose themselves via onDidDispose
}
