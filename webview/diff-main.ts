import { initRenderer } from './renderer';
import { renderDiff, addSyncButton } from './diff-renderer';
import { getStyles } from './styles';
import { getDiffStyles } from './diff-styles';
import type { DiffHierarchyDatum } from '../src/types';

declare function acquireVsCodeApi(): {
  postMessage(msg: unknown): void;
};

const vscode = acquireVsCodeApi();

// Inject base + diff styles
const styleEl = document.createElement('style');
styleEl.textContent = getStyles() + getDiffStyles();
document.head.appendChild(styleEl);

document.addEventListener('DOMContentLoaded', () => {
  initRenderer();
  // Add Sync button to toolbar — clicking sends 'sync' to the extension host,
  // which re-reads both files and posts a fresh renderDiff message.
  addSyncButton(() => vscode.postMessage({ type: 'sync' }));
  vscode.postMessage({ type: 'ready' });
});

window.addEventListener('message', (event: MessageEvent<{ type: string; data: DiffHierarchyDatum }>) => {
  if (event.data.type === 'renderDiff') {
    renderDiff(event.data.data);
  }
});
